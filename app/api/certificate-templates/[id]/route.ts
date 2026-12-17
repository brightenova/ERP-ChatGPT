import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import CertificateTemplate from "@/models/CertificateTemplate";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  bodyTemplate: z.string().trim().min(1).max(10000).optional(),
  isActive: z.boolean().optional(),
}).refine(value => Object.keys(value).length > 0, { message: "Provide at least one field." });
export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid template identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid template update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const template = await CertificateTemplate.findByIdAndUpdate(id, { $set: parsed.data }, { new: true, runValidators: true });
    if (!template) return NextResponse.json({ error: "Template not found." }, { status: 404 });
    await writeAuditLog({ action: "certificate_template_updated", module: "certificates", recordId: id, metadata: { fields: Object.keys(parsed.data).join(",") } });
    return NextResponse.json({ template });
  } catch (error) { return apiError(error); }
}
