import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { reportFilters } from "@/lib/report-filters";
import Staff from "@/models/Staff";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    await requirePermission("reports");
    const parsed = reportFilters(request.nextUrl.searchParams);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    await connectToDatabase();
    const match: Record<string, unknown> = {};
    if (parsed.dateFilter) match.joiningDate = parsed.dateFilter;
    const [byDepartment, byStatus, byEmploymentType, total] = await Promise.all([
      Staff.aggregate([{ $match: match }, { $group: { _id: "$departmentName", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      Staff.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      Staff.aggregate([{ $match: match }, { $group: { _id: "$employmentType", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      Staff.countDocuments(match),
    ]);
    await writeAuditLog({ action: "report_viewed", module: "reports", metadata: { report: "staff" } });
    return NextResponse.json({ generatedAt: new Date().toISOString(), total, byDepartment: byDepartment.map(row => ({ department: row._id, count: row.count })), byStatus: byStatus.map(row => ({ status: row._id, count: row.count })), byEmploymentType: byEmploymentType.map(row => ({ employmentType: row._id, count: row.count })) });
  } catch (error) { return apiError(error); }
}
