import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import CertificateTemplate from "@/models/CertificateTemplate";

export const runtime = "nodejs";
const schema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(2).max(20).regex(/^[a-zA-Z0-9_-]+$/),
  description: z.string().trim().max(500).optional(),
  bodyTemplate: z.string().trim().min(1).max(10000),
});
export async function GET(request: NextRequest) {
  try {
    await requirePermission("certificates");
    await connectToDatabase();
    const activeOnly = request.nextUrl.searchParams.get("activeOnly") !== "false";
    const templates = await CertificateTemplate.find(activeOnly ? { isActive: true } : {}).sort({ name: 1 }).lean();
    return NextResponse.json({ templates });
  } catch (error) { return apiError(error); }
}
export async function POST(request: NextRequest) {
  try {
    await requirePermission("certificates");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid certificate template.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const template = await CertificateTemplate.create({ ...parsed.data, code: parsed.data.code.toUpperCase() });
    await writeAuditLog({ action: "certificate_template_created", module: "certificates", recordId: template._id.toString(), metadata: { code: template.code, name: template.name } });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) { return apiError(error); }
}
