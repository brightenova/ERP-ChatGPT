import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { nextNumber } from "@/lib/numbering";
import AdmissionApplication from "@/models/AdmissionApplication";
import SchoolClass from "@/models/SchoolClass";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";
const applicationSchema = z.object({
  applicantName: z.string().trim().min(1).max(120),
  dateOfBirth: z.coerce.date(),
  gender: z.enum(["male", "female", "other"]),
  appliedClassId: z.string().refine(Types.ObjectId.isValid),
  appliedSection: z.string().trim().min(1).max(20),
  academicYearId: z.string().refine(Types.ObjectId.isValid),
  guardianName: z.string().trim().min(1).max(120),
  guardianPhone: z.string().trim().min(5).max(25),
  guardianEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
  address: z.string().trim().min(1).max(1000),
  previousSchool: z.string().trim().max(160).optional(),
  remarks: z.string().trim().max(2000).optional(),
});

export async function GET(request: NextRequest) {
  try {
    await requirePermission("admissions");
    await connectToDatabase();
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Number(params.get("page") || 1));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") || 20)));
    const filter: Record<string, unknown> = {};
    const search = params.get("search")?.trim();
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { applicantName: { $regex: escapedSearch, $options: "i" } },
        { applicationNumber: { $regex: escapedSearch, $options: "i" } },
        { guardianPhone: { $regex: escapedSearch, $options: "i" } },
      ];
    }
    const status = params.get("status");
    if (status) {
      if (!["pending", "under_review", "approved", "rejected", "waitlisted"].includes(status)) return NextResponse.json({ error: "Invalid admission status." }, { status: 400 });
      filter.status = status;
    }
    const [applications, total] = await Promise.all([
      AdmissionApplication.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      AdmissionApplication.countDocuments(filter),
    ]);
    return NextResponse.json({ applications, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("admissions");
    const parsed = applicationSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid admission application.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const [schoolClass, academicYear] = await Promise.all([
      SchoolClass.findOne({ _id: parsed.data.appliedClassId, isActive: true }).lean(),
      AcademicYear.findOne({ _id: parsed.data.academicYearId, status: { $ne: "completed" } }).lean(),
    ]);
    if (!schoolClass) return NextResponse.json({ error: "Active class not found." }, { status: 404 });
    if (!academicYear) return NextResponse.json({ error: "Academic year not found or completed." }, { status: 404 });
    const appliedSection = parsed.data.appliedSection.toUpperCase();
    if (!schoolClass.sections.includes(appliedSection)) return NextResponse.json({ error: "Section does not belong to the selected class." }, { status: 400 });
    const applicationNumber = await nextNumber("ADM");
    const application = await AdmissionApplication.create({ ...parsed.data, appliedSection, applicationNumber });
    await writeAuditLog({ action: "admission_application_created", module: "admissions", recordId: application._id.toString(), metadata: { applicationNumber } });
    return NextResponse.json({ application }, { status: 201 });
  } catch (error) { return apiError(error); }
}
