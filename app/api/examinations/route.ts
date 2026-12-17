import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Examination from "@/models/Examination";
import SchoolClass from "@/models/SchoolClass";
import AcademicYear from "@/models/AcademicYear";

export const runtime = "nodejs";
const schema = z.object({
  name: z.string().trim().min(1).max(120),
  examType: z.enum(["unit_test", "mid_term", "final", "annual", "other"]).default("other"),
  classId: z.string().refine(Types.ObjectId.isValid),
  academicYearId: z.string().refine(Types.ObjectId.isValid),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  subjects: z.array(z.object({
    code: z.string().trim().min(1).max(20),
    name: z.string().trim().min(1).max(80),
    maxMarks: z.number().int().min(1).max(1000),
    passMarks: z.number().int().min(0).max(1000),
  })).min(1).max(40),
  gradingScale: z.array(z.object({
    grade: z.string().trim().min(1).max(5),
    minPercentage: z.number().min(0).max(100),
    maxPercentage: z.number().min(0).max(100),
  })).min(1).max(15),
});

export async function GET(request: NextRequest) {
  try {
    await requirePermission("examinations");
    await connectToDatabase();
    const params = request.nextUrl.searchParams;
    const filter: Record<string, unknown> = {};
    for (const key of ["classId", "academicYearId"] as const) {
      const value = params.get(key);
      if (value) {
        if (!Types.ObjectId.isValid(value)) return NextResponse.json({ error: `Invalid ${key}.` }, { status: 400 });
        filter[key] = new Types.ObjectId(value);
      }
    }
    const examinations = await Examination.find(filter).sort({ startDate: -1 }).lean();
    return NextResponse.json({ examinations });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("examinations");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid examination.", details: parsed.error.flatten() }, { status: 400 });
    if (parsed.data.endDate < parsed.data.startDate) return NextResponse.json({ error: "End date must not be before start date." }, { status: 400 });
    const codes = parsed.data.subjects.map(s => s.code.toUpperCase());
    if (new Set(codes).size !== codes.length) return NextResponse.json({ error: "Subject codes must be unique." }, { status: 400 });
    if (parsed.data.subjects.some(s => s.passMarks > s.maxMarks)) return NextResponse.json({ error: "Pass marks cannot exceed maximum marks." }, { status: 400 });
    const grades = [...parsed.data.gradingScale].sort((a,b)=>a.minPercentage-b.minPercentage);
    if (grades.some((g,i)=>g.maxPercentage<g.minPercentage || (i>0 && g.minPercentage<=grades[i-1].maxPercentage))) return NextResponse.json({ error: "Grade ranges must be ordered and non-overlapping." }, { status: 400 });
    await connectToDatabase();
    const [schoolClass, academicYear] = await Promise.all([
      SchoolClass.findOne({ _id: parsed.data.classId, isActive: true }).lean(),
      AcademicYear.findById(parsed.data.academicYearId).lean(),
    ]);
    if (!schoolClass || !academicYear || academicYear.status === "completed") return NextResponse.json({ error: "Select an active class and available academic year." }, { status: 400 });
    const examination = await Examination.create({
      ...parsed.data, className: schoolClass.name, academicYearName: academicYear.name,
      subjects: parsed.data.subjects.map(s=>({...s,code:s.code.toUpperCase()})),
      gradingScale: grades,
    });
    await writeAuditLog({ action: "examination_created", module: "examinations", recordId: examination._id.toString() });
    return NextResponse.json({ examination }, { status: 201 });
  } catch (error) { return apiError(error); }
}
