import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Certificate from "@/models/Certificate";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  issueDate: z.coerce.date().optional(),
  purpose: z.string().trim().max(1000).optional(),
  remarks: z.string().trim().max(2000).optional(),
}).refine(value => Object.keys(value).length > 0, { message: "Provide at least one field." });
export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid certificate identifier." }, { status: 400 });
    await connectToDatabase();
    const certificate = await Certificate.findById(id).lean();
    if (!certificate) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
    await writeAuditLog({ action: "certificate_record_viewed", module: "certificates", recordId: id });
    return NextResponse.json({ certificate });
  } catch (error) { return apiError(error); }
}
export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid certificate identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid certificate update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const certificate = await Certificate.findOneAndUpdate({ _id: id, status: "draft" }, { $set: parsed.data }, { new: true, runValidators: true });
    if (!certificate) return NextResponse.json({ error: "Draft certificate not found. Issued or revoked certificates are locked." }, { status: 409 });
    await writeAuditLog({ action: "certificate_draft_updated", module: "certificates", recordId: id, metadata: { fields: Object.keys(parsed.data).join(",") } });
    return NextResponse.json({ certificate });
  } catch (error) { return apiError(error); }
}
