import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import FeeStructure from "@/models/FeeStructure";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({ name: z.string().trim().min(1).max(120).optional(), isActive: z.boolean().optional() })
  .refine(value => Object.keys(value).length > 0, { message: "Provide at least one field." });

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("fees");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid fee structure identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid fee structure update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const feeStructure = await FeeStructure.findByIdAndUpdate(id, { $set: parsed.data }, { new: true, runValidators: true }).lean();
    if (!feeStructure) return NextResponse.json({ error: "Fee structure not found." }, { status: 404 });
    await writeAuditLog({ action: "fee_structure_updated", module: "fees", recordId: id, metadata: { fields: Object.keys(parsed.data).join(",") } });
    return NextResponse.json({ feeStructure });
  } catch (error) { return apiError(error); }
}
