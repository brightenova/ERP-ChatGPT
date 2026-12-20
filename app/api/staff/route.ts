import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { nextNumber } from "@/lib/numbering";
import Staff from "@/models/Staff";
import StaffDepartment from "@/models/StaffDepartment";

export const runtime = "nodejs";
const createSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  gender: z.enum(["male", "female", "other"]).optional(),
  dateOfBirth: z.coerce.date().optional(),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  phone: z.string().trim().min(5).max(25),
  alternatePhone: z.string().trim().max(25).optional(),
  address: z.string().trim().max(1000).optional(),
  departmentId: z.string().refine(Types.ObjectId.isValid),
  designation: z.string().trim().min(1).max(100),
  employmentType: z.enum(["full_time", "part_time", "contract"]).default("full_time"),
  joiningDate: z.coerce.date(),
  qualification: z.string().trim().max(250).optional(),
  assignedSubjects: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: z.string().trim().max(25).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function GET(request: NextRequest) {
  try {
    await requirePermission("staff");
    await connectToDatabase();
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Math.min(100000, Number(params.get("page") || 1)));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") || 20)));
    const filter: Record<string, unknown> = {};
    const search = params.get("search")?.trim().slice(0, 80);
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { fullName: { $regex: escapedSearch, $options: "i" } },
        { employeeId: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } },
        { phone: { $regex: escapedSearch, $options: "i" } },
        { designation: { $regex: escapedSearch, $options: "i" } },
      ];
    }
    const departmentId = params.get("departmentId");
    if (departmentId) {
      if (!Types.ObjectId.isValid(departmentId)) return NextResponse.json({ error: "Invalid department identifier." }, { status: 400 });
      filter.departmentId = new Types.ObjectId(departmentId);
    }
    const status = params.get("status");
    if (status) {
      if (!["active", "on_leave", "inactive", "resigned"].includes(status)) return NextResponse.json({ error: "Invalid staff status." }, { status: 400 });
      filter.status = status;
    }
    const [staff, total] = await Promise.all([
      Staff.find(filter).select("-notes").sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Staff.countDocuments(filter),
    ]);
    return NextResponse.json({ staff, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("staff");
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid staff data.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const department = await StaffDepartment.findOne({ _id: parsed.data.departmentId, isActive: true }).lean();
    if (!department) return NextResponse.json({ error: "Active department not found." }, { status: 404 });
    if (!department.designations.includes(parsed.data.designation)) return NextResponse.json({ error: "Designation is not configured for this department." }, { status: 400 });
    const employeeId = await nextNumber("EMP");
    const { email, ...rest } = parsed.data;
    const member = await Staff.create({ ...rest, email: email || undefined, employeeId, departmentName: department.name });
    await writeAuditLog({ action: "staff_created", module: "staff", recordId: member._id.toString(), metadata: { employeeId, department: department.name } });
    return NextResponse.json({ staff: member }, { status: 201 });
  } catch (error) { return apiError(error); }
}
