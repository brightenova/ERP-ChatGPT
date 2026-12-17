import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import StaffDepartment from "@/models/StaffDepartment";
import Staff from "@/models/Staff";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const updateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  designations: z.array(z.string().trim().min(1).max(100)).min(1).max(50).optional(),
  isActive: z.boolean().optional(),
}).refine(value => Object.keys(value).length > 0, { message: "Provide at least one field." });

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("staff");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid department identifier." }, { status: 400 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid department update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const current = await StaffDepartment.findById(id).lean();
    if (!current) return NextResponse.json({ error: "Department not found." }, { status: 404 });
    if (parsed.data.isActive === false) {
      const linkedCount = await Staff.countDocuments({ departmentId: id });
      if (linkedCount > 0) return NextResponse.json({ error: "This department has staff records. Reassign those records before deactivating the department." }, { status: 409 });
    }
    const update = { ...parsed.data };
    if (update.designations) {
      update.designations = [...new Set(update.designations)];
      const removed = current.designations.filter(value => !update.designations!.includes(value));
      if (removed.length && await Staff.exists({ departmentId: id, designation: { $in: removed } })) {
        return NextResponse.json({ error: "A designation is assigned to existing staff and cannot be removed." }, { status: 409 });
      }
    }
    const department = await StaffDepartment.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).lean();
    await writeAuditLog({ action: "staff_department_updated", module: "staff", recordId: id, metadata: { fields: Object.keys(parsed.data).join(",") } });
    return NextResponse.json({ department });
  } catch (error) { return apiError(error); }
}
