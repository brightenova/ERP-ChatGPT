import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission, requireRole } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";
const yearSchema = z.object({
  name: z.string().trim().min(1).max(40),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  isActive: z.boolean().default(false),
}).refine((value) => value.endDate > value.startDate, { message: "End date must be after start date.", path: ["endDate"] });

export async function GET() {
  try {
    await requireRole(["school_admin", "principal", "accountant", "teacher", "receptionist"]);
    await connectToDatabase();
    const academicYears = await AcademicYear.find().sort({ startDate: -1 }).lean();
    return NextResponse.json({ academicYears });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("settings");
    const parsed = yearSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid academic year.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    if (parsed.data.isActive) {
      await AcademicYear.updateMany({}, { $set: { isActive: false, status: "completed" } });
    }
    const academicYear = await AcademicYear.create({ ...parsed.data, status: parsed.data.isActive ? "active" : "planned" });
    await writeAuditLog({ action: "academic_year_created", module: "settings", recordId: academicYear._id.toString() });
    return NextResponse.json({ academicYear }, { status: 201 });
  } catch (error) { return apiError(error); }
}
