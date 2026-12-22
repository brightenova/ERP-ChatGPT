import type { NextAuthConfig } from "next-auth";
import { ROLE_DEFAULTS, type Role, type PermissionSet, type ModuleKey } from "@/lib/access-control";

export const authConfig = {
  // Auth.js requires a providers array when initializing middleware.
  // The edge-compatible middleware uses no providers; lib/auth.ts adds Credentials.
  providers: [],
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
  pages: { signIn: "/login" },
  callbacks: {
    authorized({ auth, request }) {
      if (!auth?.user) return false;
      const pathname = request.nextUrl.pathname;
      if (auth.user.mustChangePassword && pathname !== "/account/password") {
        return Response.redirect(new URL("/account/password", request.nextUrl));
      }
      if (!auth.user.mustChangePassword && pathname === "/account/password") {
        return Response.redirect(new URL("/", request.nextUrl));
      }

      if (pathname === "/admin-notes" || pathname.startsWith("/admin-notes/")) {
        if (auth.user.role !== "school_admin") return Response.redirect(new URL("/access-denied", request.nextUrl));
        return true;
      }

      const pageModules: Array<[string, ModuleKey]> = [
        ["/students", "students"], ["/admissions", "admissions"],
        ["/examinations", "examinations"], ["/fees", "fees"],
        ["/staff", "staff"], ["/notices", "notices"], ["/reports", "reports"],
        ["/certificates", "certificates"], ["/hostel", "hostel"], ["/attendance", "attendance"],
        ["/users", "users"], ["/settings", "settings"],
      ];
      const required = pageModules.find(([prefix]) => pathname === prefix || pathname.startsWith(prefix + "/"))?.[1]
        ?? (pathname === "/" ? "dashboard" : undefined);
      if (required) {
        const role = auth.user.role as Role;
        const permissions = auth.user.permissions as PermissionSet | undefined;
        const allowed = role === "school_admin" || (permissions?.[required] ?? ROLE_DEFAULTS[role]?.[required] ?? false);
        if (!allowed) return Response.redirect(new URL("/access-denied", request.nextUrl));
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.permissions = user.permissions;
        token.mustChangePassword = user.mustChangePassword;
        token.sessionVersion = user.sessionVersion ?? 0;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.permissions = token.permissions as PermissionSet;
        session.user.mustChangePassword = Boolean(token.mustChangePassword);
        session.user.sessionVersion = Number(token.sessionVersion ?? 0);
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
