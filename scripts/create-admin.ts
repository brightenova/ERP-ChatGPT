import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db";
import User from "../models/User";
async function main() {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!name || !email || !password || password.length < 12) throw new Error("Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD (minimum 12 characters).");
  await connectToDatabase();
  if (await User.findOne({ email })) throw new Error("An account with this email already exists. No changes were made.");
  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({ name, email, passwordHash, role: "school_admin", isActive: true, mustChangePassword: true, permissions: Object.fromEntries(["dashboard","students","admissions","examinations","fees","staff","notices","reports","certificates","hostel","users","settings"].map((key) => [key, true])) });
  console.info("Initial school administrator created. Sign in and change the password immediately.");
}
main().catch((error) => { console.error(error instanceof Error ? error.message : "Admin bootstrap failed."); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
