import type { NextAuthConfig } from "next-auth";
import type { Role, PermissionSet } from "@/lib/access-control";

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
