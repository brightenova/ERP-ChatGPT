import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import SchoolProfile from "@/models/SchoolProfile";

export const runtime = "nodejs";
const profileSchema = z.object({
  name: z.string().trim().min(1).max(160),
  code: z.string().trim().max(30).optional(),
  affiliation: z.string().trim().max(160).optional(),
  email: z.union([z.string().email().max(254), z.literal("")]).optional(),
  phone: z.string().trim().max(30).optional(),
  website: z.string().trim().max(200).optional(),
  address: z.string().trim().max(1000).optional(),
  logoUrl: z.string().trim().max(1000).optional(),
  principalName: z.string().trim().max(120).optional(),
});

export async function GET() {
  try {
    await requirePermission("settings");
    await connectToDatabase();
    const profile = await SchoolProfile.findOne({ singletonKey: "school" }).lean();
    return NextResponse.json({ profile });
  } catch (error) { return apiError(error); }
}

export async function PUT(request: NextRequest) {
  try {
    await requirePermission("settings");
    const parsed = profileSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid school profile.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const profile = await SchoolProfile.findOneAndUpdate(
      { singletonKey: "school" },
      { $set: parsed.data, $setOnInsert: { singletonKey: "school" } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    await writeAuditLog({ action: "school_profile_updated", module: "settings" });
    return NextResponse.json({ profile });
  } catch (error) { return apiError(error); }
}
