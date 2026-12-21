import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { nextNumber } from "@/lib/numbering";
import FeeStructure from "@/models/FeeStructure";
import FeeInvoice from "@/models/FeeInvoice";
import Student from "@/models/Student";

export const runtime = "nodejs";
const schema = z.object({
  studentId: z.string().refine(Types.ObjectId.isValid),
  feeStructureId: z.string().refine(Types.ObjectId.isValid),
  billingPeriod: z.string().trim().max(20).optional(),
  dueDate: z.coerce.date(),
});

export async function GET(request: NextRequest) {
  try {
    await requirePermission("fees");
    await connectToDatabase();
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Math.min(100000, Number(params.get("page") || 1)));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") || 20)));
    const filter: Record<string, unknown> = {};
    const studentId = params.get("studentId");
    if (studentId) {
      if (!Types.ObjectId.isValid(studentId)) return NextResponse.json({ error: "Invalid student identifier." }, { status: 400 });
      filter.studentId = new Types.ObjectId(studentId);
    }
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const status = params.get("status");
    if (status) {
      if (!["unpaid", "partial", "paid", "overdue"].includes(status)) return NextResponse.json({ error: "Invalid invoice status." }, { status: 400 });
      if (status === "overdue") {
        filter.dueAmount = { $gt: 0 };
        filter.dueDate = { $lt: today };
      } else {
        filter.status = status;
        if (status === "unpaid" || status === "partial") filter.dueDate = { $gte: today };
      }
    }
    const [invoices, total] = await Promise.all([
      FeeInvoice.find(filter).sort({ dueDate: 1, createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      FeeInvoice.countDocuments(filter),
    ]);
    const normalizedInvoices = invoices.map(invoice => ({
      ...invoice,
      status: invoice.dueAmount > 0 && invoice.dueDate < today ? "overdue" : invoice.status,
    }));
    return NextResponse.json({ invoices: normalizedInvoices, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("fees");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid invoice request.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const [student, structure] = await Promise.all([
      Student.findOne({ _id: parsed.data.studentId, status: "active" }).lean(),
      FeeStructure.findOne({ _id: parsed.data.feeStructureId, isActive: true }).lean(),
    ]);
    if (!student) return NextResponse.json({ error: "Active student not found." }, { status: 404 });
    if (!structure) return NextResponse.json({ error: "Active fee structure not found." }, { status: 404 });
    if (student.classId.toString() !== structure.classId.toString() || student.academicYearId.toString() !== structure.academicYearId.toString()) {
      return NextResponse.json({ error: "Fee structure does not match the student's class and academic year." }, { status: 400 });
    }

    let billingPeriod: string;
    if (structure.frequency === "monthly") {
      if (!parsed.data.billingPeriod || !/^\d{4}-(0[1-9]|1[0-2])$/.test(parsed.data.billingPeriod)) {
        return NextResponse.json({ error: "Select a valid billing month." }, { status: 400 });
      }
      billingPeriod = parsed.data.billingPeriod;
    } else if (structure.frequency === "term") {
      if (!parsed.data.billingPeriod || !/^term-[1-4]$/.test(parsed.data.billingPeriod)) {
        return NextResponse.json({ error: "Select a valid term." }, { status: 400 });
      }
      billingPeriod = parsed.data.billingPeriod;
    } else {
      billingPeriod = structure.frequency === "one_time" ? "one-time" : "annual";
    }

    const duplicate = await FeeInvoice.findOne({ studentId: student._id, feeStructureId: structure._id, billingPeriod }).select("_id").lean();
    if (duplicate) return NextResponse.json({ error: "An invoice already exists for this student and billing period." }, { status: 409 });

    const invoiceNumber = await nextNumber("INV");
    const invoice = await FeeInvoice.create({
      invoiceNumber, studentId: student._id, studentName: student.name,
      admissionNumber: student.admissionNumber, classId: student.classId,
      className: student.className, section: student.section,
      academicYearId: student.academicYearId, academicYearName: student.academicYearName,
      feeStructureId: structure._id, feeStructureName: structure.name, billingPeriod,
      items: structure.items, totalAmount: structure.totalAmount,
      paidAmount: 0, dueAmount: structure.totalAmount, dueDate: parsed.data.dueDate,
      status: "unpaid",
    });
    await writeAuditLog({ action: "fee_invoice_created", module: "fees", recordId: invoice._id.toString(), metadata: { invoiceNumber, totalAmount: invoice.totalAmount, billingPeriod } });
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (error) { return apiError(error); }
}
