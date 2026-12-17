import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import FeePayment from "@/models/FeePayment";

export const runtime = "nodejs";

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
    const [payments, total] = await Promise.all([
      FeePayment.find(filter).sort({ paidAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      FeePayment.countDocuments(filter),
    ]);
    return NextResponse.json({ payments, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) { return apiError(error); }
}
