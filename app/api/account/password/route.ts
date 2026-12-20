import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectToDatabase } from "@/lib/db";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import User from "@/models/User";

export const runtime = "nodejs";
const schema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128),
}).refine(value => value.currentPassword !== value.newPassword, { message: "Choose a new password different from the current password." });

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new Error("UNAUTHENTICATED");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid password change request.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const user = await User.findOne({ _id: session.user.id, isActive: true }).select("+passwordHash");
    if (!user) throw new Error("UNAUTHENTICATED");
    if ((user.sessionVersion ?? 0) !== (session.user.sessionVersion ?? 0)) throw new Error("SESSION_REVOKED");
    const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
    if (!valid) return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
    user.set({ passwordHash: await bcrypt.hash(parsed.data.newPassword, 12), mustChangePassword: false, sessionVersion: (user.sessionVersion ?? 0) + 1 });
    await user.save();
    await writeAuditLog({ action: "password_changed", module: "users", recordId: user._id.toString() });
    return NextResponse.json({ message: "Password changed successfully. Sign in again to refresh your session." });
  } catch (error) { return apiError(error); }
}
