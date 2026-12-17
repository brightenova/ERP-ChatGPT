import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Certificate from "@/models/Certificate";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    await requirePermission("certificates");
    const number = request.nextUrl.searchParams.get("number")?.trim();
    if (!number || number.length > 80) return NextResponse.json({ error: "Provide a valid certificate number." }, { status: 400 });
    await connectToDatabase();
    const certificate = await Certificate.findOne({ certificateNumber: number }).select("certificateNumber studentName admissionNumber className section templateName issueDate status issuedAt revokedAt revocationReason").lean();
    if (!certificate) {
      await writeAuditLog({ action: "certificate_verification_failed", module: "certificates", metadata: { certificateNumber: number } });
      return NextResponse.json({ valid: false, message: "Certificate number not found." }, { status: 404 });
    }
    await writeAuditLog({ action: "certificate_verified", module: "certificates", recordId: certificate._id.toString(), metadata: { certificateNumber: number, status: certificate.status } });
    return NextResponse.json({ valid: certificate.status === "issued", certificate });
  } catch (error) { return apiError(error); }
}
