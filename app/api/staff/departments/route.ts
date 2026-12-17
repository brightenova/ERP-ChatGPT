import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import StaffDepartment from "@/models/StaffDepartment";

export const runtime = "nodejs";
const departmentSchema = z.object({
  name: z.string().trim().min(1).max(80),
  designations: z.array(z.string().trim().min(1).max(100)).min(1).max(50),
});

export async function GET() {
  try {
    await requirePermission("staff");
    await connectToDatabase();
    const departments = await StaffDepartment.find({}).sort({ name: 1 }).lean();
    return NextResponse.json({ departments });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("staff");
    const parsed = departmentSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid department data.", details: parsed.error.flatten() }, { status: 400 });
    const designations = [...new Set(parsed.data.designations.map(value => value.trim()).filter(Boolean))];
    await connectToDatabase();
    const department = await StaffDepartment.create({ name: parsed.data.name, designations });
    await writeAuditLog({ action: "staff_department_created", module: "staff", recordId: department._id.toString(), metadata: { name: department.name } });
    return NextResponse.json({ department }, { status: 201 });
  } catch (error) { return apiError(error); }
}
