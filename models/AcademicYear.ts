import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const academicYearSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  isActive: { type: Boolean, default: false, index: true },
  status: { type: String, enum: ["planned", "active", "completed"], default: "planned" },
}, { timestamps: true, versionKey: false });

academicYearSchema.index({ name: 1 }, { unique: true });
academicYearSchema.pre("validate", function () {
  if (this.startDate && this.endDate && this.endDate <= this.startDate) {
    this.invalidate("endDate", "End date must be after start date.");
  }
  if (this.isActive) this.status = "active";
});

export type AcademicYearDocument = InferSchemaType<typeof academicYearSchema>;
const AcademicYear = (mongoose.models.AcademicYear as Model<AcademicYearDocument>) || mongoose.model<AcademicYearDocument>("AcademicYear", academicYearSchema);
export default AcademicYear;
