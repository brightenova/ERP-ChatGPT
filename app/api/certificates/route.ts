import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Certificate from "@/models/Certificate";
import CertificateTemplate from "@/models/CertificateTemplate";
import Student from "@/models/Student";

export const runtime = "nodejs";
const createSchema = z.object({
  studentId: z.string().refine(Types.ObjectId.isValid),
  templateId: z.string().refine(Types.ObjectId.isValid),
  issueDate: z.coerce.date(),
  purpose: z.string().trim().max(1000).optional(),
  remarks: z.string().trim().max(2000).optional(),
});
export async function GET(request: NextRequest) {
  try {
    await requirePermission("certificates");
    await connectToDatabase();
    const params = request.nextUrl.searchParams;
    const filter: Record<string, unknown> = {};
    const studentId = params.get("studentId");
    const status = params.get("status");
    if (studentId) {
      if (!Types.ObjectId.isValid(studentId)) return NextResponse.json({ error: "Invalid student identifier." }, { status: 400 });
      filter.studentId = new Types.ObjectId(studentId);
    }
    if (status) {
      if (!["draft", "issued", "revoked"].includes(status)) return NextResponse.json({ error: "Invalid certificate status." }, { status: 400 });
      filter.status = status;
    }
    const search = params.get("search")?.trim().slice(0, 80);
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { studentName: { $regex: escapedSearch, $options: "i" } },
        { admissionNumber: { $regex: escapedSearch, $options: "i" } },
        { certificateNumber: { $regex: escapedSearch, $options: "i" } },
        { templateName: { $regex: escapedSearch, $options: "i" } },
      ];
    }
    const page = Math.max(1, Math.min(100000, Number(params.get("page") || 1)));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") || 20)));
    const [certificates, total] = await Promise.all([
      Certificate.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Certificate.countDocuments(filter),
    ]);
    await writeAuditLog({ action: "certificate_register_viewed", module: "certificates", metadata: { count: certificates.length, page } });
    return NextResponse.json({ certificates, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) { return apiError(error); }
}
export async function POST(request: NextRequest) {
  try {
    await requirePermission("certificates");
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid certificate request.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const [student, template] = await Promise.all([
      Student.findOne({ _id: parsed.data.studentId, status: "active" }).lean(),
      CertificateTemplate.findOne({ _id: parsed.data.templateId, isActive: true }).lean(),
    ]);
    if (!student) return NextResponse.json({ error: "Active student not found." }, { status: 404 });
    if (!template) return NextResponse.json({ error: "Active certificate template not found." }, { status: 404 });
    const certificate = await Certificate.create({
      studentId: student._id, studentName: student.name, admissionNumber: student.admissionNumber,
      className: student.className, section: student.section, academicYearName: student.academicYearName,
      templateId: template._id, templateName: template.name, templateCode: template.code,
      bodySnapshot: template.bodyTemplate, issueDate: parsed.data.issueDate,
      purpose: parsed.data.purpose, remarks: parsed.data.remarks, status: "draft",
    });
    await writeAuditLog({ action: "certificate_draft_created", module: "certificates", recordId: certificate._id.toString(), metadata: { templateCode: template.code, admissionNumber: student.admissionNumber } });
    return NextResponse.json({ certificate }, { status: 201 });
  } catch (error) { return apiError(error); }
}
