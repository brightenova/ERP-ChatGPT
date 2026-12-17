import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { reportFilters } from "@/lib/report-filters";
import Student from "@/models/Student";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    await requirePermission("reports");
    const parsed = reportFilters(request.nextUrl.searchParams);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    await connectToDatabase();
    const match: Record<string, unknown> = {};
    if (parsed.academicYearId) match.academicYearId = parsed.academicYearId;
    if (parsed.dateFilter) match.admissionDate = parsed.dateFilter;
    const [byClass, byStatus, total] = await Promise.all([
      Student.aggregate([{ $match: match }, { $group: { _id: { className: "$className", section: "$section" }, count: { $sum: 1 } } }, { $sort: { "_id.className": 1, "_id.section": 1 } }]),
      Student.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      Student.countDocuments(match),
    ]);
    await writeAuditLog({ action: "report_viewed", module: "reports", metadata: { report: "students" } });
    return NextResponse.json({ generatedAt: new Date().toISOString(), total, byClass: byClass.map(row => ({ className: row._id.className, section: row._id.section, count: row.count })), byStatus: byStatus.map(row => ({ status: row._id, count: row.count })) });
  } catch (error) { return apiError(error); }
}
