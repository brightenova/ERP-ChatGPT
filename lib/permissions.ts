import "server-only";
import { auth } from "@/lib/auth";
import { connectToDatabase } from "@/lib/db";
import User from "@/models/User";
import SystemSettings from "@/models/SystemSettings";
import { ROLE_DEFAULTS, type ModuleKey, type PermissionSet, type Role } from "@/lib/access-control";
export { MODULES, ROLES } from "@/lib/access-control";
export type { ModuleKey, PermissionSet, Role } from "@/lib/access-control";

export function hasPermission(role: Role, permissions: PermissionSet | undefined, module: ModuleKey) {
  if (role === "school_admin") return true;
  return permissions?.[module] ?? ROLE_DEFAULTS[role][module] ?? false;
}

async function getCurrentUser() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("UNAUTHENTICATED");
  await connectToDatabase();
  const current = await User.findById(session.user.id).select("name email role permissions isActive mustChangePassword sessionVersion").lean();
  if (!current || !current.isActive) throw new Error("UNAUTHENTICATED");
  if ((current.sessionVersion ?? 0) !== (session.user.sessionVersion ?? 0)) throw new Error("SESSION_REVOKED");
  if (current.role !== "school_admin") {
    const systemSettings = await SystemSettings.findOne({ singletonKey: "system" }).select("maintenanceMode").lean();
    if (systemSettings?.maintenanceMode) throw new Error("MAINTENANCE_MODE");
  }
  const permissions = current.permissions instanceof Map
    ? Object.fromEntries(current.permissions) as PermissionSet
    : (current.permissions ?? {}) as PermissionSet;
  return { ...session.user, id: session.user.id, name: current.name, email: current.email, role: current.role as Role, permissions, mustChangePassword: current.mustChangePassword };
}

export async function requirePermission(module: ModuleKey) {
  const user = await getCurrentUser();
  if (user.mustChangePassword) throw new Error("PASSWORD_CHANGE_REQUIRED");
  if (!hasPermission(user.role, user.permissions, module)) throw new Error("FORBIDDEN");
  return user;
}

export async function requireRole(allowedRoles: Role[]) {
  const user = await getCurrentUser();
  if (user.mustChangePassword) throw new Error("PASSWORD_CHANGE_REQUIRED");
  if (!allowedRoles.includes(user.role)) throw new Error("FORBIDDEN");
  return user;
}
