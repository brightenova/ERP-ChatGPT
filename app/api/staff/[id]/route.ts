import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Staff from "@/models/Staff";
import StaffDepartment from "@/models/StaffDepartment";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const updateSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  gender: z.enum(["male", "female", "other"]).optional(),
  dateOfBirth: z.coerce.date().nullable().optional(),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  phone: z.string().trim().min(5).max(25).optional(),
  alternatePhone: z.string().trim().max(25).optional(),
  address: z.string().trim().max(1000).optional(),
  departmentId: z.string().refine(Types.ObjectId.isValid).optional(),
  designation: z.string().trim().min(1).max(100).optional(),
  employmentType: z.enum(["full_time", "part_time", "contract"]).optional(),
  joiningDate: z.coerce.date().optional(),
  qualification: z.string().trim().max(250).optional(),
  assignedSubjects: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: z.string().trim().max(25).optional(),
  status: z.enum(["active", "on_leave", "inactive", "resigned"]).optional(),
  notes: z.string().trim().max(2000).optional(),
}).refine(value => Object.keys(value).length > 0, { message: "Provide at least one field." });

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("staff");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid staff identifier." }, { status: 400 });
    await connectToDatabase();
    const staff = await Staff.findById(id).lean();
    if (!staff) return NextResponse.json({ error: "Staff record not found." }, { status: 404 });
    return NextResponse.json({ staff });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("staff");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid staff identifier." }, { status: 400 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid staff update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const current = await Staff.findById(id).lean();
    if (!current) return NextResponse.json({ error: "Staff record not found." }, { status: 404 });
    const update = { ...parsed.data } as Record<string, unknown>;
    const unset: Record<string, 1> = {};
    if (update.email === "") { delete update.email; unset.email = 1; }
    const departmentId = (update.departmentId as string | undefined) || current.departmentId.toString();
    const designation = (update.designation as string | undefined) || current.designation;
    if (update.departmentId || update.designation) {
      const department = await StaffDepartment.findOne({ _id: departmentId, isActive: true }).lean();
      if (!department) return NextResponse.json({ error: "Active department not found." }, { status: 404 });
      if (!department.designations.includes(designation)) return NextResponse.json({ error: "Designation is not configured for this department." }, { status: 400 });
      update.departmentId = department._id;
      update.departmentName = department.name;
    }
    const updateOperation: Record<string, unknown> = { $set: update };
    if (Object.keys(unset).length) updateOperation.$unset = unset;
    const member = await Staff.findByIdAndUpdate(id, updateOperation, { new: true, runValidators: true }).lean();
    await writeAuditLog({ action: "staff_updated", module: "staff", recordId: id, metadata: { fields: Object.keys(parsed.data).join(",") } });
    return NextResponse.json({ staff: member });
  } catch (error) { return apiError(error); }
}
