import type { DefaultSession } from "next-auth";
import type { Role, PermissionSet } from "@/lib/access-control";

declare module "next-auth" {
  interface User {
    role: Role;
    permissions: PermissionSet;
    mustChangePassword: boolean;
    sessionVersion: number;
  }

  interface Session {
    user: {
      id: string;
      role: Role;
      permissions: PermissionSet;
      mustChangePassword: boolean;
      sessionVersion: number;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    permissions?: PermissionSet;
    mustChangePassword?: boolean;
    sessionVersion?: number;
  }
}
