import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import Certificate from "@/models/Certificate";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    await requirePermission("certificates");
    const number = request.nextUrl.searchParams.get("number")?.trim();
    if (!number || number.length > 80) return NextResponse.json({ error: "Provide a valid certificate number." }, { status: 400 });
    await connectToDatabase();
    const certificate = await Certificate.findOne({ certificateNumber: number }).select("certificateNumber studentName admissionNumber className section templateName issueDate status issuedAt revokedAt revocationReason").lean();
    if (!certificate) return NextResponse.json({ valid: false, message: "Certificate number not found." }, { status: 404 });
    return NextResponse.json({ valid: certificate.status === "issued", certificate });
  } catch (error) { return apiError(error); }
}
