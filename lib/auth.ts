import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import User from "@/models/User";
import { authConfig } from "@/lib/auth.config";
import type { Role, PermissionSet } from "@/lib/access-control";

const credentialsSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "School account",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;
        await connectToDatabase();
        const user = await User.findOne({
          email: parsed.data.email.toLowerCase(),
          isActive: true,
        }).select("+passwordHash");
        if (!user) return null;
        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) return null;
        user.lastLoginAt = new Date();
        await user.save();
        const permissions = Object.fromEntries(user.permissions ?? []) as PermissionSet;
        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role as Role,
          permissions,
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
});
