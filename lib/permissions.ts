import "server-only";

import { auth } from "@/lib/auth";

export const ROLES = [
  "school_admin",
  "principal",
  "accountant",
  "teacher",
  "receptionist",
] as const;

export type Role = (typeof ROLES)[number];

export const MODULES = [
  "dashboard",
  "students",
  "admissions",
  "examinations",
  "fees",
  "staff",
  "notices",
  "reports",
  "certificates",
  "hostel",
  "users",
  "settings",
] as const;

export type ModuleKey = (typeof MODULES)[number];
export type PermissionSet = Partial<Record<ModuleKey, boolean>>;

const ROLE_DEFAULTS: Record<Role, PermissionSet> = {
  school_admin: Object.fromEntries(MODULES.map((key) => [key, true])),
  principal: {
    dashboard: true, students: true, admissions: true, examinations: true,
    fees: true, staff: true, notices: true, reports: true,
    certificates: true, hostel: true, users: false, settings: false,
  },
  accountant: {
    dashboard: true, students: true, admissions: false, examinations: false,
    fees: true, staff: false, notices: true, reports: true,
    certificates: false, hostel: false, users: false, settings: false,
  },
  teacher: {
    dashboard: true, students: true, admissions: false, examinations: true,
    fees: false, staff: false, notices: true, reports: false,
    certificates: false, hostel: false, users: false, settings: false,
  },
  receptionist: {
    dashboard: true, students: true, admissions: true, examinations: false,
    fees: false, staff: false, notices: true, reports: false,
    certificates: true, hostel: false, users: false, settings: false,
  },
};

export function hasPermission(
  role: Role,
  permissions: PermissionSet | undefined,
  module: ModuleKey,
) {
  if (role === "school_admin") return true;
  return permissions?.[module] ?? ROLE_DEFAULTS[role][module] ?? false;
}

export async function requirePermission(module: ModuleKey) {
  const session = await auth();
  if (!session?.user?.id || !session.user.role) {
    throw new Error("UNAUTHENTICATED");
  }
  if (!hasPermission(session.user.role, session.user.permissions, module)) {
    throw new Error("FORBIDDEN");
  }
  return session.user;
}

export async function requireRole(allowedRoles: Role[]) {
  const session = await auth();
  if (!session?.user?.id || !session.user.role) {
    throw new Error("UNAUTHENTICATED");
  }
  if (!allowedRoles.includes(session.user.role)) {
    throw new Error("FORBIDDEN");
  }
  return session.user;
}
