import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import FeeInvoice from "@/models/FeeInvoice";
import FeePayment from "@/models/FeePayment";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("fees");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid invoice identifier." }, { status: 400 });
    await connectToDatabase();
    const invoice = await FeeInvoice.findById(id).lean();
    if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    const payments = await FeePayment.find({ invoiceId: id }).sort({ paidAt: -1 }).lean();
    return NextResponse.json({ invoice, payments });
  } catch (error) { return apiError(error); }
}
