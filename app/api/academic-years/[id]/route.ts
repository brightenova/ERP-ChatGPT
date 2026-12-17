import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";
const updateSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  isActive: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field to update." });

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("settings");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid academic year identifier." }, { status: 400 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid academic year update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const current = await AcademicYear.findById(id);
    if (!current) return NextResponse.json({ error: "Academic year not found." }, { status: 404 });
    const startDate = parsed.data.startDate ?? current.startDate;
    const endDate = parsed.data.endDate ?? current.endDate;
    if (endDate <= startDate) return NextResponse.json({ error: "End date must be after start date." }, { status: 400 });
    if (parsed.data.isActive) await AcademicYear.updateMany({ _id: { $ne: id } }, { $set: { isActive: false, status: "completed" } });
    const update = { ...parsed.data, ...(parsed.data.isActive === true ? { status: "active" } : {}), ...(parsed.data.isActive === false ? { status: "planned" } : {}) };
    const academicYear = await AcademicYear.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).lean();
    await writeAuditLog({ action: "academic_year_updated", module: "settings", recordId: id });
    return NextResponse.json({ academicYear });
  } catch (error) { return apiError(error); }
}
