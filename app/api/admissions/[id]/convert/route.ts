import { NextRequest, NextResponse } from "next/server";
import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { nextNumber } from "@/lib/numbering";
import AdmissionApplication from "@/models/AdmissionApplication";
import Student from "@/models/Student";
import SchoolClass from "@/models/SchoolClass";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: Context) {
  try {
    await requirePermission("admissions");
    await requirePermission("students");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid application identifier." }, { status: 400 });
    await connectToDatabase();
    const existing = await Student.findOne({ admissionApplicationId: id }).lean();
    if (existing) return NextResponse.json({ student: existing, alreadyConverted: true });
    const application = await AdmissionApplication.findById(id).lean();
    if (!application) return NextResponse.json({ error: "Application not found." }, { status: 404 });
    if (application.status !== "approved") return NextResponse.json({ error: "Only approved applications can be converted." }, { status: 409 });
    if (application.studentId) return NextResponse.json({ error: "Application is already linked to a student." }, { status: 409 });
    const [schoolClass, academicYear] = await Promise.all([
      SchoolClass.findOne({ _id: application.appliedClassId, isActive: true }).lean(),
      AcademicYear.findOne({ _id: application.academicYearId, status: { $ne: "completed" } }).lean(),
    ]);
    if (!schoolClass || !schoolClass.sections.includes(application.appliedSection)) return NextResponse.json({ error: "The selected class or section is no longer active." }, { status: 409 });
    if (!academicYear) return NextResponse.json({ error: "The academic year is no longer available." }, { status: 409 });

    const admissionNumber = await nextNumber("STU");
    const session = await mongoose.startSession();
    let createdStudentId: Types.ObjectId | undefined;
    try {
      createdStudentId = await session.withTransaction(async () => {
        const [student] = await Student.create([{
          admissionNumber,
          admissionApplicationId: application._id,
          name: application.applicantName,
          gender: application.gender,
          dateOfBirth: application.dateOfBirth,
          classId: application.appliedClassId,
          className: schoolClass.name,
          section: application.appliedSection,
          academicYearId: application.academicYearId,
          academicYearName: academicYear.name,
          guardianName: application.guardianName,
          guardianPhone: application.guardianPhone,
          guardianEmail: application.guardianEmail,
          address: application.address,
          admissionDate: new Date(),
          status: "active",
        }], { session });
        const updated = await AdmissionApplication.findOneAndUpdate(
          { _id: application._id, status: "approved", studentId: null },
          { $set: { studentId: student._id } },
          { new: true, session },
        );
        if (!updated) throw new Error("APPLICATION_ALREADY_CONVERTED");
        return student._id as Types.ObjectId;
      });
    } finally {
      await session.endSession();
    }
    if (!createdStudentId) throw new Error("STUDENT_CONVERSION_FAILED");
    await writeAuditLog({ action: "admission_converted_to_student", module: "admissions", recordId: id, metadata: { admissionNumber } });
    await writeAuditLog({ action: "student_created_from_admission", module: "students", recordId: createdStudentId.toString(), metadata: { admissionNumber } });
    const student = await Student.findById(createdStudentId).lean();
    return NextResponse.json({ student, alreadyConverted: false }, { status: 201 });
  } catch (error) { return apiError(error); }
}
