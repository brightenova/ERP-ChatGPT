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
        if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) return null;
        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) {
          const now = new Date();
          await User.updateOne(
            { _id: user._id, isActive: true, $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] },
            [
              { $set: { failedLoginAttempts: { $add: [{ $ifNull: ["$failedLoginAttempts", 0] }, 1] } } },
              {
                $set: {
                  lockedUntil: {
                    $cond: [
                      { $gte: ["$failedLoginAttempts", 5] },
                      new Date(now.getTime() + 15 * 60 * 1000),
                      "$lockedUntil",
                    ],
                  },
                  failedLoginAttempts: {
                    $cond: [{ $gte: ["$failedLoginAttempts", 5] }, 0, "$failedLoginAttempts"],
                  },
                },
              },
            ],
          );
          return null;
        }
        await User.updateOne(
          { _id: user._id, isActive: true },
          { $set: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } },
        );
        const permissions = Object.fromEntries(user.permissions ?? []) as PermissionSet;
        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role as Role,
          permissions,
          mustChangePassword: user.mustChangePassword,
          sessionVersion: user.sessionVersion ?? 0,
        };
      },
    }),
  ],
});
