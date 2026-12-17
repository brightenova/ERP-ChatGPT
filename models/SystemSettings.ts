import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const gradeSchema = new Schema({
  grade: { type: String, required: true, trim: true, uppercase: true, maxlength: 8 },
  min: { type: Number, required: true, min: 0, max: 100 },
  max: { type: Number, required: true, min: 0, max: 100 },
}, { _id: false });

const systemSettingsSchema = new Schema({
  singletonKey: { type: String, default: "system", unique: true, immutable: true },
  gradingScale: { type: [gradeSchema], default: [] },
  fees: {
    currency: { type: String, enum: ["INR", "USD"], default: "INR" },
    lateFee: { type: Number, min: 0, default: 0 },
    gracePeriodDays: { type: Number, min: 0, max: 365, default: 0 },
    receiptPrefix: { type: String, trim: true, maxlength: 20, default: "RCT" },
    financialYear: { type: String, enum: ["april_march", "january_december"], default: "april_march" },
  },
  certificates: {
    numberPrefix: { type: String, trim: true, maxlength: 20, default: "CRT" },
    defaultSignatory: { type: String, trim: true, maxlength: 120, default: "Principal" },
    numberingMethod: { type: String, enum: ["sequential", "academic_year"], default: "sequential" },
    showLogo: { type: Boolean, default: true },
    includeSchoolSeal: { type: Boolean, default: true },
  },
  preferences: {
    timezone: { type: String, default: "Asia/Kolkata", maxlength: 64 },
    dateFormat: { type: String, enum: ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"], default: "DD/MM/YYYY" },
    language: { type: String, enum: ["en", "hi"], default: "en" },
    adminNotifications: { type: Boolean, default: true },
  },
  maintenanceMode: { type: Boolean, default: false },
  maintenanceMessage: { type: String, trim: true, maxlength: 500, default: "The school ERP is temporarily unavailable for maintenance." },
}, { timestamps: true, versionKey: false });

systemSettingsSchema.pre("validate", function () {
  const grades = this.gradingScale ?? [];
  const sorted = [...grades].sort((a, b) => a.min - b.min);
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].max < sorted[i].min) this.invalidate("gradingScale", "Each grade maximum must be at least its minimum.");
    if (i > 0 && sorted[i].min <= sorted[i - 1].max) this.invalidate("gradingScale", "Grade ranges must not overlap.");
  }
});

export type SystemSettingsDocument = InferSchemaType<typeof systemSettingsSchema>;
const SystemSettings = (mongoose.models.SystemSettings as Model<SystemSettingsDocument>) || mongoose.model<SystemSettingsDocument>("SystemSettings", systemSettingsSchema);
export default SystemSettings;
