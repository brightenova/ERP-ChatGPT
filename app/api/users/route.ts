import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { ROLES } from "@/lib/access-control";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import User from "@/models/User";

export const runtime = "nodejs";
const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  role: z.enum(ROLES).default("teacher"),
});

export async function GET(request: NextRequest) {
  try {
    await requireRole(["school_admin"]);
    await connectToDatabase();
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Math.min(100000, Number(params.get("page") || 1)));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") || 20)));
    const filter: Record<string, unknown> = {};
    const search = params.get("search")?.trim().slice(0, 80);
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } },
      ];
    }
    const role = params.get("role");
    if (role) {
      if (!ROLES.includes(role as (typeof ROLES)[number])) return NextResponse.json({ error: "Invalid role." }, { status: 400 });
      filter.role = role;
    }
    const active = params.get("active");
    if (active !== null) {
      if (active !== "true" && active !== "false") return NextResponse.json({ error: "Invalid active filter." }, { status: 400 });
      filter.isActive = active === "true";
    }
    const [users, total] = await Promise.all([
      User.find(filter).select("name email role permissions isActive mustChangePassword lastLoginAt createdAt").sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      User.countDocuments(filter),
    ]);
    await writeAuditLog({ action: "users_list_viewed", module: "users", metadata: { page, pageSize, total } });
    return NextResponse.json({ users, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole(["school_admin"]);
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid user account data.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const email = parsed.data.email.toLowerCase();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await User.create({
      name: parsed.data.name,
      email,
      passwordHash,
      role: parsed.data.role,
      permissions: {},
      isActive: true,
      mustChangePassword: true,
    });
    await writeAuditLog({ action: "user_created", module: "users", recordId: user._id.toString(), metadata: { email, role: user.role } });
    return NextResponse.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role, isActive: user.isActive, mustChangePassword: user.mustChangePassword } }, { status: 201 });
  } catch (error) { return apiError(error); }
}
