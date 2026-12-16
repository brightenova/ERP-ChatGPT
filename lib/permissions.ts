import "server-only";
import { auth } from "@/lib/auth";
import { ROLE_DEFAULTS, type ModuleKey, type PermissionSet, type Role } from "@/lib/access-control";
export { MODULES, ROLES } from "@/lib/access-control";
export type { ModuleKey, PermissionSet, Role } from "@/lib/access-control";
export function hasPermission(role: Role, permissions: PermissionSet | undefined, module: ModuleKey) {
  if (role === "school_admin") return true;
  return permissions?.[module] ?? ROLE_DEFAULTS[role][module] ?? false;
}
export async function requirePermission(module: ModuleKey) {
  const session = await auth();
  if (!session?.user?.id || !session.user.role) throw new Error("UNAUTHENTICATED");
  if (!hasPermission(session.user.role, session.user.permissions, module)) throw new Error("FORBIDDEN");
  return session.user;
}
export async function requireRole(allowedRoles: Role[]) {
  const session = await auth();
  if (!session?.user?.id || !session.user.role) throw new Error("UNAUTHENTICATED");
  if (!allowedRoles.includes(session.user.role)) throw new Error("FORBIDDEN");
  return session.user;
}
