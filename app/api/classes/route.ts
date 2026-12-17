import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import SchoolClass from "@/models/SchoolClass";

export const runtime = "nodejs";
const classSchema = z.object({
  name: z.string().trim().min(1).max(60),
  code: z.string().trim().max(20).optional(),
  displayOrder: z.number().int().min(0).max(999).default(0),
  sections: z.array(z.string().trim().min(1).max(20)).max(30).default([]),
  isActive: z.boolean().default(true),
}).refine((value) => new Set(value.sections.map((s) => s.toUpperCase())).size === value.sections.length, { message: "Section names must be unique.", path: ["sections"] });

export async function GET() {
  try {
    await requirePermission("students");
    await connectToDatabase();
    const classes = await SchoolClass.find().sort({ displayOrder: 1, name: 1 }).lean();
    return NextResponse.json({ classes });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("settings");
    const parsed = classSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid class data.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const schoolClass = await SchoolClass.create({
      ...parsed.data,
      sections: parsed.data.sections.map((section) => section.toUpperCase()),
    });
    await writeAuditLog({ action: "class_created", module: "settings", recordId: schoolClass._id.toString() });
    return NextResponse.json({ schoolClass }, { status: 201 });
  } catch (error) { return apiError(error); }
}
