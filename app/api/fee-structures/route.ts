import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import FeeStructure from "@/models/FeeStructure";
import SchoolClass from "@/models/SchoolClass";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";
const schema = z.object({
  name: z.string().trim().min(1).max(120),
  classId: z.string().refine(Types.ObjectId.isValid),
  academicYearId: z.string().refine(Types.ObjectId.isValid),
  frequency: z.enum(["annual", "term", "monthly", "one_time"]).default("annual"),
  items: z.array(z.object({
    code: z.string().trim().min(1).max(30),
    name: z.string().trim().min(1).max(100),
    amount: z.number().finite().min(0).max(100000000),
  })).min(1).max(50),
  isActive: z.boolean().default(true),
});

export async function GET() {
  try {
    await requirePermission("fees");
    await connectToDatabase();
    const feeStructures = await FeeStructure.find().sort({ academicYearName: -1, className: 1, name: 1 }).lean();
    return NextResponse.json({ feeStructures });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("fees");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid fee structure.", details: parsed.error.flatten() }, { status: 400 });
    const codes = parsed.data.items.map(item => item.code.toUpperCase());
    if (new Set(codes).size !== codes.length) return NextResponse.json({ error: "Fee item codes must be unique." }, { status: 400 });
    await connectToDatabase();
    const [schoolClass, academicYear] = await Promise.all([
      SchoolClass.findOne({ _id: parsed.data.classId, isActive: true }).lean(),
      AcademicYear.findById(parsed.data.academicYearId).lean(),
    ]);
    if (!schoolClass || !academicYear || academicYear.status === "completed") return NextResponse.json({ error: "Select an active class and available academic year." }, { status: 400 });
    const totalAmount = parsed.data.items.reduce((sum, item) => sum + item.amount, 0);
    const feeStructure = await FeeStructure.create({
      ...parsed.data, className: schoolClass.name, academicYearName: academicYear.name,
      items: parsed.data.items.map(item => ({ ...item, code: item.code.toUpperCase() })),
      totalAmount,
    });
    await writeAuditLog({ action: "fee_structure_created", module: "fees", recordId: feeStructure._id.toString(), metadata: { totalAmount, itemCount: parsed.data.items.length } });
    return NextResponse.json({ feeStructure }, { status: 201 });
  } catch (error) { return apiError(error); }
}
