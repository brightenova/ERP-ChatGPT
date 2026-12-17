import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { nextNumber } from "@/lib/numbering";
import Certificate from "@/models/Certificate";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function POST(_request: NextRequest, context: Context) {
  try {
    const actor = await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid certificate identifier." }, { status: 400 });
    await connectToDatabase();
    const current = await Certificate.findOne({ _id: id, status: "draft" }).lean();
    if (!current) return NextResponse.json({ error: "Draft certificate not found or already processed." }, { status: 409 });
    const certificateNumber = await nextNumber("CRT");
    const certificate = await Certificate.findOneAndUpdate(
      { _id: id, status: "draft" },
      { $set: { certificateNumber, status: "issued", issuedAt: new Date(), issuedBy: new Types.ObjectId(actor.id) } },
      { new: true, runValidators: true },
    );
    if (!certificate) return NextResponse.json({ error: "Certificate was processed by another request. Refresh and try again." }, { status: 409 });
    await writeAuditLog({ action: "certificate_issued", module: "certificates", recordId: id, metadata: { certificateNumber, admissionNumber: certificate.admissionNumber } });
    return NextResponse.json({ certificate });
  } catch (error) { return apiError(error); }
}
