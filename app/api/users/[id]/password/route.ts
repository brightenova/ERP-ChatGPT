import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import User from "@/models/User";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({ password: z.string().min(12).max(128) });

export async function POST(request: NextRequest, context: Context) {
  try {
    const actor = await requireRole(["school_admin"]);
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid user identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Password must be between 12 and 128 characters.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const user = await User.findById(id).select("_id email");
    if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });
    user.set({ passwordHash: await bcrypt.hash(parsed.data.password, 12), mustChangePassword: true, sessionVersion: (user.sessionVersion ?? 0) + 1 });
    await user.save();
    await writeAuditLog({ action: "user_password_reset", module: "users", recordId: id, metadata: { initiatedBy: actor.id } });
    return NextResponse.json({ message: "Password reset successfully. The user must change it after signing in." });
  } catch (error) { return apiError(error); }
}
