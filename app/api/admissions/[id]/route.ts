import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import AdmissionApplication from "@/models/AdmissionApplication";
import SchoolClass from "@/models/SchoolClass";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  status: z.enum(["pending", "under_review", "approved", "rejected", "waitlisted"]).optional(),
  remarks: z.string().trim().max(2000).optional(),
}).refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field." });
const transitions: Record<string, string[]> = {
  pending: ["under_review", "approved", "rejected", "waitlisted"],
  under_review: ["approved", "rejected", "waitlisted", "pending"],
  waitlisted: ["under_review", "approved", "rejected"],
  approved: [],
  rejected: [],
};

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("admissions");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid application identifier." }, { status: 400 });
    await connectToDatabase();
    const application = await AdmissionApplication.findById(id).lean();
    if (!application) return NextResponse.json({ error: "Application not found." }, { status: 404 });
    return NextResponse.json({ application });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("admissions");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid application identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid application update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const current = await AdmissionApplication.findById(id);
    if (!current) return NextResponse.json({ error: "Application not found." }, { status: 404 });
    if (parsed.data.status && !transitions[current.status]?.includes(parsed.data.status)) {
      return NextResponse.json({ error: `Cannot change application status from ${current.status} to ${parsed.data.status}.` }, { status: 409 });
    }
    if (current.studentId && parsed.data.status && parsed.data.status !== "approved") {
      return NextResponse.json({ error: "A converted application cannot change status." }, { status: 409 });
    }
    if (parsed.data.status === "approved") {
      const schoolClass = await SchoolClass.findOne({ _id: current.appliedClassId, isActive: true }).lean();
      if (!schoolClass || !schoolClass.sections.includes(current.appliedSection)) return NextResponse.json({ error: "The selected class or section is no longer active." }, { status: 409 });
    }
    if (parsed.data.status) current.status = parsed.data.status;
    if (parsed.data.remarks !== undefined) current.remarks = parsed.data.remarks;
    await current.save();
    await writeAuditLog({ action: "admission_application_updated", module: "admissions", recordId: id, metadata: { status: current.status } });
    return NextResponse.json({ application: current });
  } catch (error) { return apiError(error); }
}
