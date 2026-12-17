import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import SchoolClass from "@/models/SchoolClass";

export const runtime = "nodejs";
const updateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  code: z.string().trim().max(20).optional(),
  displayOrder: z.number().int().min(0).max(999).optional(),
  sections: z.array(z.string().trim().min(1).max(20)).max(30).optional(),
  isActive: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field to update." })
  .refine((value) => !value.sections || new Set(value.sections.map((s) => s.toUpperCase())).size === value.sections.length, { message: "Section names must be unique." });

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("settings");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid class identifier." }, { status: 400 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid class update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const data = { ...parsed.data, ...(parsed.data.sections ? { sections: parsed.data.sections.map((s) => s.toUpperCase()) } : {}) };
    const schoolClass = await SchoolClass.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true }).lean();
    if (!schoolClass) return NextResponse.json({ error: "Class not found." }, { status: 404 });
    await writeAuditLog({ action: "class_updated", module: "settings", recordId: id });
    return NextResponse.json({ schoolClass });
  } catch (error) { return apiError(error); }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    await requirePermission("settings");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid class identifier." }, { status: 400 });
    await connectToDatabase();
    const schoolClass = await SchoolClass.findByIdAndUpdate(id, { $set: { isActive: false } }, { new: true }).lean();
    if (!schoolClass) return NextResponse.json({ error: "Class not found." }, { status: 404 });
    await writeAuditLog({ action: "class_archived", module: "settings", recordId: id });
    return NextResponse.json({ success: true, schoolClass });
  } catch (error) { return apiError(error); }
}
