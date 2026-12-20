import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { MODULES, ROLES } from "@/lib/access-control";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import User from "@/models/User";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const updateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().max(254).optional(),
  role: z.enum(ROLES).optional(),
  permissions: z.record(z.string(), z.boolean()).optional(),
  isActive: z.boolean().optional(),
}).strict().refine(value => Object.keys(value).length > 0, { message: "Provide at least one field." }).refine(
  value => !value.permissions || Object.keys(value.permissions).every(key => (MODULES as readonly string[]).includes(key)),
  { message: "Permissions contain an unknown module." },
);

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requireRole(["school_admin"]);
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid user identifier." }, { status: 400 });
    await connectToDatabase();
    const user = await User.findById(id).select("name email role permissions isActive mustChangePassword lastLoginAt createdAt updatedAt").lean();
    if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });
    await writeAuditLog({ action: "user_viewed", module: "users", recordId: id });
    return NextResponse.json({ user });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const actor = await requireRole(["school_admin"]);
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid user identifier." }, { status: 400 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid user update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const current = await User.findById(id);
    if (!current) return NextResponse.json({ error: "User not found." }, { status: 404 });
    const changingOwnAccess = current._id.toString() === actor.id && (parsed.data.role !== undefined || parsed.data.isActive === false);
    if (changingOwnAccess) return NextResponse.json({ error: "You cannot change your own role or deactivate your own account." }, { status: 400 });

    const nextRole = parsed.data.role ?? current.role;
    const nextActive = parsed.data.isActive ?? current.isActive;
    if (current.role === "school_admin" && current.isActive && (nextRole !== "school_admin" || !nextActive)) {
      const otherAdmins = await User.countDocuments({ _id: { $ne: current._id }, role: "school_admin", isActive: true });
      if (otherAdmins === 0) return NextResponse.json({ error: "The school must retain at least one active administrator." }, { status: 409 });
    }

    const update: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.email) update.email = parsed.data.email.toLowerCase();
    if (parsed.data.permissions) update.permissions = new Map(Object.entries(parsed.data.permissions));
    if (parsed.data.role !== undefined || parsed.data.permissions !== undefined || parsed.data.isActive !== undefined) {
      update.sessionVersion = (current.sessionVersion ?? 0) + 1;
    }
    const user = await User.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true })
      .select("name email role permissions isActive mustChangePassword lastLoginAt").lean();
    await writeAuditLog({
      action: "user_updated",
      module: "users",
      recordId: id,
      metadata: { fields: Object.keys(parsed.data).join(","), role: user?.role ?? current.role, isActive: user?.isActive ?? current.isActive },
    });
    return NextResponse.json({ user });
  } catch (error) { return apiError(error); }
}
