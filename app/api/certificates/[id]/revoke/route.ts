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
const schema = z.object({ reason: z.string().trim().min(3).max(500) });
export async function POST(request: NextRequest, context: Context) {
  try {
    const actor = await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid certificate identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "A revocation reason is required.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const certificate = await Certificate.findOneAndUpdate(
      { _id: id, status: "issued" },
      { $set: { status: "revoked", revokedAt: new Date(), revokedBy: new Types.ObjectId(actor.id), revocationReason: parsed.data.reason } },
      { new: true, runValidators: true },
    );
    if (!certificate) return NextResponse.json({ error: "Issued certificate not found or already revoked." }, { status: 409 });
    await writeAuditLog({ action: "certificate_revoked", module: "certificates", recordId: id, metadata: { certificateNumber: certificate.certificateNumber || "", reason: parsed.data.reason } });
    return NextResponse.json({ certificate });
  } catch (error) { return apiError(error); }
}
