import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { reportFilters, reportAuditMetadata } from "@/lib/report-filters";
import Student from "@/models/Student";
import AdmissionApplication from "@/models/AdmissionApplication";
import FeeInvoice from "@/models/FeeInvoice";
import FeePayment from "@/models/FeePayment";
import Examination from "@/models/Examination";
import ExamResult from "@/models/ExamResult";
import Staff from "@/models/Staff";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("reports");
    const parsed = reportFilters(request.nextUrl.searchParams);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    await connectToDatabase();
    const studentFilter: Record<string, unknown> = { status: "active" };
    const invoiceFilter: Record<string, unknown> = {};
    const paymentFilter: Record<string, unknown> = {};
    const applicationFilter: Record<string, unknown> = {};
    const examFilter: Record<string, unknown> = { status: "published" };
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (parsed.academicYearId) {
      studentFilter.academicYearId = parsed.academicYearId;
      invoiceFilter.academicYearId = parsed.academicYearId;
      examFilter.academicYearId = parsed.academicYearId;
    }
    if (parsed.dateFilter) {
      applicationFilter.createdAt = parsed.dateFilter;
      paymentFilter.paidAt = parsed.dateFilter;
    }
    const publishedExams = await Examination.find(examFilter).select("_id").lean();
    const [students, applications, invoices, payments, resultStats, staff] = await Promise.all([
      Student.countDocuments(studentFilter),
      AdmissionApplication.countDocuments(applicationFilter),
      FeeInvoice.aggregate([{ $match: invoiceFilter }, { $group: { _id: null, invoiced: { $sum: "$totalAmount" }, outstanding: { $sum: "$dueAmount" }, overdueCount: { $sum: { $cond: [{ $and: [{ $gt: ["$dueAmount", 0] }, { $lt: ["$dueDate", today] }] }, 1, 0] } } } }]),
      FeePayment.aggregate([{ $match: paymentFilter }, { $group: { _id: null, collected: { $sum: "$amount" }, count: { $sum: 1 } } }]),
      ExamResult.aggregate([
        { $match: { examinationId: { $in: publishedExams.map(exam => exam._id) } } },
        { $group: { _id: null, results: { $sum: 1 }, passed: { $sum: { $cond: [{ $eq: ["$result", "pass"] }, 1, 0] } }, averagePercentage: { $avg: "$percentage" } } },
      ]),
      Staff.countDocuments({ status: { $in: ["active", "on_leave"] } }),
    ]);
    const fee = invoices[0] ?? { invoiced: 0, outstanding: 0, overdueCount: 0 };
    const collection = payments[0] ?? { collected: 0, count: 0 };
    const exams = resultStats[0] ?? { results: 0, passed: 0, averagePercentage: 0 };
    await writeAuditLog({ action: "report_viewed", module: "reports", metadata: reportAuditMetadata("overview", { from: request.nextUrl.searchParams.get("from"), to: request.nextUrl.searchParams.get("to"), academicYearId: request.nextUrl.searchParams.get("academicYearId") }) });
    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      filters: { from: request.nextUrl.searchParams.get("from"), to: request.nextUrl.searchParams.get("to"), academicYearId: request.nextUrl.searchParams.get("academicYearId") },
      metrics: {
        activeStudents: students, admissionApplications: applications, feeInvoiced: fee.invoiced,
        feeCollected: collection.collected, feeOutstanding: fee.outstanding, overdueInvoices: fee.overdueCount,
        paymentCount: collection.count, publishedExaminations: publishedExams.length, examResults: exams.results,
        examPassRate: exams.results ? Number(((exams.passed / exams.results) * 100).toFixed(2)) : 0,
        averageExamPercentage: Number((exams.averagePercentage ?? 0).toFixed(2)), activeOrOnLeaveStaff: staff,
      },
    });
  } catch (error) { return apiError(error); }
}
