import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { reportFilters } from "@/lib/report-filters";
import FeeInvoice from "@/models/FeeInvoice";
import FeePayment from "@/models/FeePayment";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    await requirePermission("reports");
    const parsed = reportFilters(request.nextUrl.searchParams);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    await connectToDatabase();
    const invoiceMatch: Record<string, unknown> = {};
    const paymentMatch: Record<string, unknown> = {};
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (parsed.academicYearId) invoiceMatch.academicYearId = parsed.academicYearId;
    if (parsed.dateFilter) { invoiceMatch.createdAt = parsed.dateFilter; paymentMatch.paidAt = parsed.dateFilter; }
    const overdueExpression = { $and: [{ $gt: ["$dueAmount", 0] }, { $lt: ["$dueDate", today] }] };
    const [invoiceTotals, invoiceStatuses, collectionsByMethod, monthlyCollections] = await Promise.all([
      FeeInvoice.aggregate([{ $match: invoiceMatch }, { $group: { _id: null, invoiceCount: { $sum: 1 }, invoiced: { $sum: "$totalAmount" }, paid: { $sum: "$paidAmount" }, outstanding: { $sum: "$dueAmount" }, overdue: { $sum: { $cond: [overdueExpression, 1, 0] } } } }]),
      FeeInvoice.aggregate([{ $match: invoiceMatch }, { $set: { calculatedStatus: { $cond: [overdueExpression, "overdue", "$status"] } } }, { $group: { _id: "$calculatedStatus", count: { $sum: 1 }, dueAmount: { $sum: "$dueAmount" } } }, { $sort: { _id: 1 } }]),
      FeePayment.aggregate([{ $match: paymentMatch }, { $group: { _id: "$paymentMethod", amount: { $sum: "$amount" }, transactions: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      FeePayment.aggregate([{ $match: paymentMatch }, { $group: { _id: { year: { $year: "$paidAt" }, month: { $month: "$paidAt" } }, amount: { $sum: "$amount" }, transactions: { $sum: 1 } } }, { $sort: { "_id.year": 1, "_id.month": 1 } }]),
    ]);
    await writeAuditLog({ action: "report_viewed", module: "reports", metadata: { report: "fees" } });
    return NextResponse.json({ generatedAt: new Date().toISOString(), totals: invoiceTotals[0] ?? { invoiceCount: 0, invoiced: 0, paid: 0, outstanding: 0, overdue: 0 }, byInvoiceStatus: invoiceStatuses.map(row => ({ status: row._id, count: row.count, outstanding: row.dueAmount })), collectionsByMethod: collectionsByMethod.map(row => ({ method: row._id, amount: row.amount, transactions: row.transactions })), monthlyCollections: monthlyCollections.map(row => ({ year: row._id.year, month: row._id.month, amount: row.amount, transactions: row.transactions })) });
  } catch (error) { return apiError(error); }
}
