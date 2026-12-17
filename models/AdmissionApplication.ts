import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const admissionApplicationSchema = new Schema({
  applicationNumber: { type: String, required: true, unique: true, trim: true },
  applicantName: { type: String, required: true, trim: true, maxlength: 120, index: true },
  dateOfBirth: { type: Date, required: true },
  gender: { type: String, enum: ["male", "female", "other"], required: true },
  appliedClassId: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true, index: true },
  appliedSection: { type: String, required: true, trim: true, uppercase: true },
  academicYearId: { type: Schema.Types.ObjectId, ref: "AcademicYear", required: true, index: true },
  guardianName: { type: String, required: true, trim: true, maxlength: 120 },
  guardianPhone: { type: String, required: true, trim: true, maxlength: 25 },
  guardianEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
  address: { type: String, required: true, trim: true, maxlength: 1000 },
  previousSchool: { type: String, trim: true, maxlength: 160 },
  status: { type: String, enum: ["pending", "under_review", "approved", "rejected", "waitlisted"], default: "pending", index: true },
  remarks: { type: String, trim: true, maxlength: 2000 },
  studentId: { type: Schema.Types.ObjectId, ref: "Student", default: null },
}, { timestamps: true, versionKey: false });

admissionApplicationSchema.index({ applicantName: "text", applicationNumber: "text", guardianPhone: "text" });
export type AdmissionApplicationDocument = InferSchemaType<typeof admissionApplicationSchema>;
const AdmissionApplication = (mongoose.models.AdmissionApplication as Model<AdmissionApplicationDocument>) || mongoose.model<AdmissionApplicationDocument>("AdmissionApplication", admissionApplicationSchema);
export default AdmissionApplication;
