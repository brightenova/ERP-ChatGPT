import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import SystemSettings from "@/models/SystemSettings";

export const runtime = "nodejs";
const gradeSchema = z.object({
  grade: z.string().trim().min(1).max(8).transform(value => value.toUpperCase()),
  min: z.number().min(0).max(100),
  max: z.number().min(0).max(100),
}).refine(value => value.max >= value.min, { message: "Maximum must be greater than or equal to minimum." });

const updateSchema = z.object({
  gradingScale: z.array(gradeSchema).max(30).optional(),
  fees: z.object({
    currency: z.enum(["INR", "USD"]).optional(),
    lateFee: z.number().min(0).max(10000000).optional(),
    gracePeriodDays: z.number().int().min(0).max(365).optional(),
    receiptPrefix: z.string().trim().min(1).max(20).optional(),
    financialYear: z.enum(["april_march", "january_december"]).optional(),
  }).strict().optional(),
  certificates: z.object({
    numberPrefix: z.string().trim().min(1).max(20).optional(),
    defaultSignatory: z.string().trim().min(1).max(120).optional(),
    numberingMethod: z.enum(["sequential", "academic_year"]).optional(),
    showLogo: z.boolean().optional(),
    includeSchoolSeal: z.boolean().optional(),
  }).strict().optional(),
  preferences: z.object({
    timezone: z.string().trim().min(1).max(64).optional(),
    dateFormat: z.enum(["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"]).optional(),
    language: z.enum(["en", "hi"]).optional(),
    adminNotifications: z.boolean().optional(),
  }).strict().optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(500).optional(),
}).strict().refine(value => Object.keys(value).length > 0, { message: "Provide at least one setting." });

function rangesAreValid(grades: Array<{min:number;max:number}>) {
  const sorted=[...grades].sort((a,b)=>a.min-b.min);
  return sorted.every((g,i)=>g.max>=g.min && (i===0 || g.min>sorted[i-1].max));
}

export async function GET() {
  try {
    await requireRole(["school_admin"]);
    await connectToDatabase();
    const settings = await SystemSettings.findOne({ singletonKey: "system" }).lean();
    await writeAuditLog({ action: "system_settings_viewed", module: "settings" });
    return NextResponse.json({ settings });
  } catch (error) { return apiError(error); }
}

export async function PUT(request: NextRequest) {
  try {
    await requireRole(["school_admin"]);
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid system settings.", details: parsed.error.flatten() }, { status: 400 });
    if (parsed.data.gradingScale && !rangesAreValid(parsed.data.gradingScale)) {
      return NextResponse.json({ error: "Grade ranges must be ordered, non-overlapping and have maximums no lower than minimums." }, { status: 400 });
    }
    await connectToDatabase();
    const update: Record<string, unknown> = {};
    for (const [key,value] of Object.entries(parsed.data)) {
      if (key === "fees" || key === "certificates" || key === "preferences") {
        for (const [nestedKey,nestedValue] of Object.entries(value as Record<string,unknown>)) update[`${key}.${nestedKey}`] = nestedValue;
      } else update[key] = value;
    }
    const settings = await SystemSettings.findOneAndUpdate(
      { singletonKey: "system" },
      { $set: update, $setOnInsert: { singletonKey: "system" } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    await writeAuditLog({ action: "system_settings_updated", module: "settings", metadata: { fields: Object.keys(parsed.data).join(",") } });
    return NextResponse.json({ settings });
  } catch (error) { return apiError(error); }
}
