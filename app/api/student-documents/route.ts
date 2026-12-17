import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { writeAuditLog } from "@/lib/audit";
import Student from "@/models/Student";
import StudentDocument from "@/models/StudentDocument";

export const runtime = "nodejs";
const schema = z.object({
  studentId: z.string().refine(Types.ObjectId.isValid),
  documentType: z.string().trim().min(1).max(120),
  category: z.enum(["identity", "admission", "academic", "other"]).default("other"),
  notes: z.string().trim().max(1000).optional(),
});
export async function GET(request: NextRequest) {
  try {
    await requirePermission("certificates");
    await connectToDatabase();
    const studentId = request.nextUrl.searchParams.get("studentId");
    const filter: Record<string, unknown> = {};
    if (studentId) {
      if (!Types.ObjectId.isValid(studentId)) return NextResponse.json({ error: "Invalid student identifier." }, { status: 400 });
      filter.studentId = new Types.ObjectId(studentId);
    }
    const status = request.nextUrl.searchParams.get("status");
    if (status) {
      if (!["requested", "received", "verified", "rejected"].includes(status)) return NextResponse.json({ error: "Invalid document status." }, { status: 400 });
      filter.status = status;
    }
    const documents = await StudentDocument.find(filter).sort({ createdAt: -1 }).lean();
    await writeAuditLog({ action: "student_document_register_viewed", module: "certificates", metadata: { count: documents.length } });
    return NextResponse.json({ documents });
  } catch (error) { return apiError(error); }
}
export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("certificates");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid student document request.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const student = await Student.findById(parsed.data.studentId).lean();
    if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    const document = await StudentDocument.create({
      ...parsed.data, studentName: student.name, admissionNumber: student.admissionNumber,
      status: "requested", createdBy: new Types.ObjectId(actor.id),
    });
    await writeAuditLog({ action: "student_document_requested", module: "certificates", recordId: document._id.toString(), metadata: { admissionNumber: student.admissionNumber, documentType: document.documentType } });
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) { return apiError(error); }
}
