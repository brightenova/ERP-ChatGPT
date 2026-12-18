import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";
export async function GET() {
  try {
    await requirePermission("reports");
    await connectToDatabase();
    const academicYears = await AcademicYear.find().select("_id name startDate endDate status isActive").sort({ startDate: -1 }).lean();
    await writeAuditLog({ action: "report_filters_viewed", module: "reports" });
    return NextResponse.json({ academicYears });
  } catch (error) { return apiError(error); }
}
