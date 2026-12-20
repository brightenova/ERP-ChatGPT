import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { MODULES, ROLES } from "@/lib/access-control";
const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true, default: "teacher" },
  permissions: { type: Map, of: Boolean, default: () => new Map() },
  isActive: { type: Boolean, default: true, index: true },
  mustChangePassword: { type: Boolean, default: true },
  sessionVersion: { type: Number, default: 0, min: 0 },
  lastLoginAt: { type: Date, default: null },
  failedLoginAttempts: { type: Number, default: 0, min: 0 },
  lockedUntil: { type: Date, default: null },
}, { timestamps: true, versionKey: false });
export type UserDocument = InferSchemaType<typeof userSchema>;
const User = (mongoose.models.User as Model<UserDocument>) || mongoose.model<UserDocument>("User", userSchema);
export default User;
