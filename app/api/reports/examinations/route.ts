import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { reportFilters } from "@/lib/report-filters";
import ExamResult from "@/models/ExamResult";
import Examination from "@/models/Examination";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    await requirePermission("reports");
    const parsed = reportFilters(request.nextUrl.searchParams);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const classId = request.nextUrl.searchParams.get("classId");
    if (classId && !Types.ObjectId.isValid(classId)) return NextResponse.json({ error: "Invalid class identifier." }, { status: 400 });
    await connectToDatabase();
    const examMatch: Record<string, unknown> = { status: "published" };
    if (parsed.academicYearId) examMatch.academicYearId = parsed.academicYearId;
    if (classId) examMatch.classId = new Types.ObjectId(classId);
    if (parsed.dateFilter) examMatch.publishedAt = parsed.dateFilter;
    const examinations = await Examination.find(examMatch).select("name examType className academicYearName startDate publishedAt").sort({ publishedAt: -1 }).lean();
    const publishedIds = examinations.map(exam => exam._id);
    const resultMatch: Record<string, unknown> = { examinationId: { $in: publishedIds } };
    if (classId) resultMatch.classId = new Types.ObjectId(classId);
    const [outcomes, grades, classPerformance] = await Promise.all([
      ExamResult.aggregate([{ $match: resultMatch }, { $group: { _id: null, students: { $sum: 1 }, passed: { $sum: { $cond: [{ $eq: ["$result", "pass"] }, 1, 0] } }, failed: { $sum: { $cond: [{ $eq: ["$result", "fail"] }, 1, 0] } }, averagePercentage: { $avg: "$percentage" } } }]),
      ExamResult.aggregate([{ $match: resultMatch }, { $group: { _id: "$grade", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      ExamResult.aggregate([{ $match: resultMatch }, { $group: { _id: { className: "$className", section: "$section" }, students: { $sum: 1 }, passed: { $sum: { $cond: [{ $eq: ["$result", "pass"] }, 1, 0] } }, averagePercentage: { $avg: "$percentage" } } }, { $sort: { "_id.className": 1, "_id.section": 1 } }]),
    ]);
    const summary = outcomes[0] ?? { students: 0, passed: 0, failed: 0, averagePercentage: 0 };
    await writeAuditLog({ action: "report_viewed", module: "reports", metadata: { report: "examinations" } });
    return NextResponse.json({ generatedAt: new Date().toISOString(), examinations, summary: { ...summary, passRate: summary.students ? Number(((summary.passed / summary.students) * 100).toFixed(2)) : 0, averagePercentage: Number((summary.averagePercentage ?? 0).toFixed(2)) }, gradeDistribution: grades.map(row => ({ grade: row._id, count: row.count })), classPerformance: classPerformance.map(row => ({ className: row._id.className, section: row._id.section, students: row.students, passed: row.passed, passRate: row.students ? Number(((row.passed / row.students) * 100).toFixed(2)) : 0, averagePercentage: Number((row.averagePercentage ?? 0).toFixed(2)) })) });
  } catch (error) { return apiError(error); }
}
