import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { reportFilters } from "@/lib/report-filters";
import AdmissionApplication from "@/models/AdmissionApplication";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    await requirePermission("reports");
    const parsed = reportFilters(request.nextUrl.searchParams);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    await connectToDatabase();
    const match: Record<string, unknown> = {};
    if (parsed.dateFilter) match.createdAt = parsed.dateFilter;
    if (parsed.academicYearId) match.academicYearId = parsed.academicYearId;
    const [byStatus, byClass, total, converted] = await Promise.all([
      AdmissionApplication.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      AdmissionApplication.aggregate([{ $match: match }, { $group: { _id: "$appliedClassId", className: { $first: "$appliedClassId" }, count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      AdmissionApplication.countDocuments(match),
      AdmissionApplication.countDocuments({ ...match, studentId: { $ne: null } }),
    ]);
    await writeAuditLog({ action: "report_viewed", module: "reports", metadata: { report: "admissions" } });
    return NextResponse.json({ generatedAt: new Date().toISOString(), total, converted, conversionRate: total ? Number(((converted / total) * 100).toFixed(2)) : 0, byStatus: byStatus.map(row => ({ status: row._id, count: row.count })), byClass: byClass.map(row => ({ classId: row._id, count: row.count })) });
  } catch (error) { return apiError(error); }
}
