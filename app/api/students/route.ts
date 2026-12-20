import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { nextNumber } from "@/lib/numbering";
import Student from "@/models/Student";
import SchoolClass from "@/models/SchoolClass";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";
const studentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  gender: z.enum(["male", "female", "other"]),
  dateOfBirth: z.coerce.date(),
  classId: z.string().refine(Types.ObjectId.isValid),
  section: z.string().trim().min(1).max(20),
  academicYearId: z.string().refine(Types.ObjectId.isValid),
  rollNumber: z.string().trim().max(30).optional(),
  guardianName: z.string().trim().min(1).max(120),
  guardianPhone: z.string().trim().min(5).max(25),
  guardianEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
  address: z.string().trim().min(1).max(1000),
  admissionDate: z.coerce.date().optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function GET(request: NextRequest) {
  try {
    await requirePermission("students");
    await connectToDatabase();
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Math.min(100000, Number(params.get("page") || 1)));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") || 20)));
    const filter: Record<string, unknown> = {};
    const search = params.get("search")?.trim();
    if (search) {
      const escapedSearch = search.slice(0, 80).replace(/[.*+?^${}()|[\\]\\]/g, "\\    if (search) filter.$or = [
      { name: { $regex: search.slice(0, 80), $options: "i" } },
      { admissionNumber: { $regex: search.slice(0, 80), $options: "i" } },
      { guardianPhone: { $regex: search.slice(0, 80), $options: "i" } },
      { guardianName: { $regex: search.slice(0, 80), $options: "i" } },
    ];");
      filter.$or = [
        { name: { $regex: escapedSearch, $options: "i" } },
        { admissionNumber: { $regex: escapedSearch, $options: "i" } },
        { guardianPhone: { $regex: escapedSearch, $options: "i" } },
        { guardianName: { $regex: escapedSearch, $options: "i" } },
      ];
    }
    for (const key of ["classId", "academicYearId"] as const) {
      const value = params.get(key);
      if (value) {
        if (!Types.ObjectId.isValid(value)) return NextResponse.json({ error: `Invalid ${key}.` }, { status: 400 });
        filter[key] = new Types.ObjectId(value);
      }
    }
    const status = params.get("status");
    if (status) {
      if (!["active", "inactive", "withdrawn"].includes(status)) return NextResponse.json({ error: "Invalid student status." }, { status: 400 });
      filter.status = status;
    }
    const [students, total] = await Promise.all([
      Student.find(filter).select("-notes").sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Student.countDocuments(filter),
    ]);
    return NextResponse.json({ students, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("students");
    const parsed = studentSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid student data.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const [schoolClass, academicYear] = await Promise.all([
      SchoolClass.findOne({ _id: parsed.data.classId, isActive: true }).lean(),
      AcademicYear.findOne({ _id: parsed.data.academicYearId, status: { $ne: "completed" } }).lean(),
    ]);
    if (!schoolClass) return NextResponse.json({ error: "Active class not found." }, { status: 404 });
    if (!academicYear) return NextResponse.json({ error: "Academic year not found or completed." }, { status: 404 });
    const section = parsed.data.section.toUpperCase();
    if (!schoolClass.sections.includes(section)) return NextResponse.json({ error: "Section does not belong to the selected class." }, { status: 400 });
    const admissionNumber = await nextNumber("STU");
    const student = await Student.create({
      ...parsed.data, admissionNumber, section,
      className: schoolClass.name, academicYearName: academicYear.name,
      admissionDate: parsed.data.admissionDate || new Date(),
    });
    await writeAuditLog({ action: "student_created", module: "students", recordId: student._id.toString(), metadata: { admissionNumber } });
    return NextResponse.json({ student }, { status: 201 });
  } catch (error) { return apiError(error); }
}
