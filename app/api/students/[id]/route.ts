import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Student from "@/models/Student";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const updateSchema = z.object({
  rollNumber: z.string().trim().max(30).optional(),
  guardianName: z.string().trim().min(1).max(120).optional(),
  guardianPhone: z.string().trim().min(5).max(25).optional(),
  guardianEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
  address: z.string().trim().min(1).max(1000).optional(),
  status: z.enum(["active", "inactive", "withdrawn"]).optional(),
  notes: z.string().trim().max(2000).optional(),
}).refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field." });

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("students");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid student identifier." }, { status: 400 });
    await connectToDatabase();
    const student = await Student.findById(id).lean();
    if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    return NextResponse.json({ student });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("students");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid student identifier." }, { status: 400 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid student update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const student = await Student.findByIdAndUpdate(id, { $set: parsed.data }, { new: true, runValidators: true }).lean();
    if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    await writeAuditLog({ action: "student_updated", module: "students", recordId: id, metadata: { fields: Object.keys(parsed.data).join(",") } });
    return NextResponse.json({ student });
  } catch (error) { return apiError(error); }
}
