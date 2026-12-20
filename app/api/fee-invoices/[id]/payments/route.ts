import { NextRequest, NextResponse } from "next/server";
import mongoose, { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { nextNumber } from "@/lib/numbering";
import FeeInvoice from "@/models/FeeInvoice";
import FeePayment from "@/models/FeePayment";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  amount: z.number().finite().positive().max(100000000),
  paymentMethod: z.enum(["cash", "cheque", "upi", "bank_transfer"]),
  transactionReference: z.string().trim().max(100).optional(),
  paidAt: z.coerce.date().optional(),
  remarks: z.string().trim().max(500).optional(),
});

export async function POST(request: NextRequest, context: Context) {
  try {
    await requirePermission("fees");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid invoice identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid payment details.", details: parsed.error.flatten() }, { status: 400 });
    if (["cheque", "upi", "bank_transfer"].includes(parsed.data.paymentMethod) && !parsed.data.transactionReference) {
      return NextResponse.json({ error: "A cheque number or transaction reference is required for this payment method." }, { status: 400 });
    }
    await connectToDatabase();
    const invoice = await FeeInvoice.findById(id).lean();
    if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    if (parsed.data.amount > invoice.dueAmount) return NextResponse.json({ error: "Payment exceeds the outstanding balance." }, { status: 400 });
    const receiptNumber = await nextNumber("RCT");
    const session = await mongoose.startSession();
    let paymentId: Types.ObjectId | undefined;
    try {
      paymentId = await session.withTransaction(async (): Promise<Types.ObjectId> => {
        const updated = await FeeInvoice.findOneAndUpdate(
          { _id: id, dueAmount: { $gte: parsed.data.amount } },
          [
            { $set: {
              paidAmount: { $add: ["$paidAmount", parsed.data.amount] },
              dueAmount: { $subtract: ["$dueAmount", parsed.data.amount] },
            } },
            { $set: {
              status: { $cond: [{ $eq: ["$dueAmount", 0] }, "paid", "partial"] },
            } },
          ],
          { new: true, session },
        );
        if (!updated) throw new Error("PAYMENT_EXCEEDS_OUTSTANDING");
        const [payment] = await FeePayment.create([{
          receiptNumber, invoiceId: invoice._id, studentId: invoice.studentId,
          studentName: invoice.studentName, admissionNumber: invoice.admissionNumber,
          amount: parsed.data.amount, paymentMethod: parsed.data.paymentMethod,
          transactionReference: parsed.data.transactionReference,
          paidAt: parsed.data.paidAt || new Date(), remarks: parsed.data.remarks,
        }], { session });
        return payment._id;
      });
    } finally { await session.endSession(); }
    if (!paymentId) throw new Error("PAYMENT_RECORD_FAILED");
    await writeAuditLog({ action: "fee_payment_recorded", module: "fees", recordId: paymentId.toString(), metadata: { receiptNumber, amount: parsed.data.amount, paymentMethod: parsed.data.paymentMethod, invoiceId: id } });
    const [payment, updatedInvoice] = await Promise.all([
      FeePayment.findById(paymentId).lean(),
      FeeInvoice.findById(id).lean(),
    ]);
    return NextResponse.json({ payment, invoice: updatedInvoice }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PAYMENT_EXCEEDS_OUTSTANDING") {
      return NextResponse.json({ error: "The outstanding balance changed. Refresh the invoice and try again." }, { status: 409 });
    }
    return apiError(error);
  }
}
