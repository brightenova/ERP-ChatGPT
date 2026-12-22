import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import AttendanceSession from "@/models/AttendanceSession";
import Student from "@/models/Student";
import SchoolClass from "@/models/SchoolClass";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";

const querySchema = z.object({
  classId: z.string().refine(Types.ObjectId.isValid),
  academicYearId: z.string().refine(Types.ObjectId.isValid),
  section: z.string().trim().min(1).max(20),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
const saveSchema = querySchema.extend({
  records: z.array(z.object({
    studentId: z.string().refine(Types.ObjectId.isValid),
    status: z.enum(["present", "absent", "late", "leave"]),
    remarks: z.string().trim().max(250).optional(),
  })).min(1).max(500),
});

function validDateKey(value: string) {
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function GET(request: NextRequest) {
  try {
    await requirePermission("attendance");
    const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      return NextResponse.json({ error: "Select a valid class, section, academic year and date." }, { status: 400 });
    }
    if (!validDateKey(parsed.data.dateKey)) {
      return NextResponse.json({ error: "Select a valid attendance date." }, { status: 400 });
    }
    await connectToDatabase();
    const { classId, academicYearId, section, dateKey } = parsed.data;
    const [schoolClass, academicYear] = await Promise.all([
      SchoolClass.findOne({ _id: classId, isActive: true }).lean(),
      AcademicYear.findById(academicYearId).lean(),
    ]);
    if (!schoolClass || !academicYear) return NextResponse.json({ error: "Class or academic year not found." }, { status: 404 });
    if (!schoolClass.sections.includes(section.toUpperCase())) {
      return NextResponse.json({ error: "The selected section does not belong to this class." }, { status: 400 });
    }
    const rosterFilter = { classId, academicYearId, section: section.toUpperCase(), status: "active" };
    const [students, attendance, totalStudents] = await Promise.all([
      Student.find(rosterFilter)
        .select("name admissionNumber rollNumber className section")
        .sort({ rollNumber: 1, name: 1 }).limit(500).lean(),
      AttendanceSession.findOne({ classId, academicYearId, section: section.toUpperCase(), dateKey }).lean(),
      Student.countDocuments(rosterFilter),
    ]);
    if (totalStudents > 500) {
      return NextResponse.json({ error: "This class section has more than 500 active students. Attendance entry is limited to 500 students per class section." }, { status: 409 });
    }
    return NextResponse.json({
      students,
      attendance: attendance ? { records: attendance.records, markedByName: attendance.markedByName, updatedAt: attendance.updatedAt } : null,
      className: schoolClass.name,
      academicYearName: academicYear.name,
      dateKey,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("attendance");
    const parsed = saveSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid attendance data.", details: parsed.error.flatten() }, { status: 400 });
    if (!validDateKey(parsed.data.dateKey)) return NextResponse.json({ error: "Attendance date is invalid." }, { status: 400 });
    const ids = parsed.data.records.map(record => record.studentId);
    if (new Set(ids).size !== ids.length) return NextResponse.json({ error: "A student appears more than once." }, { status: 400 });

    await connectToDatabase();
    const { classId, academicYearId, section, dateKey } = parsed.data;
    const [schoolClass, academicYear, students] = await Promise.all([
      SchoolClass.findOne({ _id: classId, isActive: true }).lean(),
      AcademicYear.findById(academicYearId).lean(),
      Student.find({
        _id: { $in: ids }, classId, academicYearId,
        section: section.toUpperCase(), status: "active",
      }).select("name admissionNumber rollNumber").lean(),
    ]);
    if (!schoolClass || !academicYear) return NextResponse.json({ error: "Class or academic year not found." }, { status: 404 });
    if (!schoolClass.sections.includes(section.toUpperCase())) return NextResponse.json({ error: "The selected section does not belong to this class." }, { status: 400 });
    const enrolledCount = await Student.countDocuments({ classId, academicYearId, section: section.toUpperCase(), status: "active" });
    if (students.length !== ids.length || ids.length !== enrolledCount) return NextResponse.json({ error: "The attendance list does not match the complete active class roster. Reload the class list and try again." }, { status: 409 });

    const studentById = new Map(students.map(student => [student._id.toString(), student]));
    const records = parsed.data.records.map(record => {
      const student = studentById.get(record.studentId);
      if (!student) throw new Error("ATTENDANCE_ROSTER_CHANGED");
      return {
        studentId: student._id,
        studentName: student.name,
        admissionNumber: student.admissionNumber,
        rollNumber: student.rollNumber || "",
        status: record.status,
        remarks: record.remarks || "",
        markedAt: new Date(),
      };
    });

    const session = await AttendanceSession.findOneAndUpdate(
      { classId, academicYearId, section: section.toUpperCase(), dateKey },
      {
        $set: {
          className: schoolClass.name,
          section: section.toUpperCase(),
          academicYearName: academicYear.name,
          records,
          markedBy: new Types.ObjectId(actor.id),
          markedByName: actor.name,
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();

    await writeAuditLog({
      action: "attendance_saved",
      module: "attendance",
      recordId: session._id.toString(),
      metadata: { dateKey, className: schoolClass.name, section: section.toUpperCase(), students: records.length },
    });
    return NextResponse.json({ attendance: session, saved: records.length });
  } catch (error) {
    if (error instanceof Error && error.message === "ATTENDANCE_ROSTER_CHANGED") {
      return NextResponse.json({ error: "The class roster changed. Reload and try again." }, { status: 409 });
    }
    return apiError(error);
  }
}
