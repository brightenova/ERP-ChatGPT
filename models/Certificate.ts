import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const certificateSchema = new Schema({
  certificateNumber: { type: String, unique: true, sparse: true, trim: true },
  studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true, index: true },
  studentName: { type: String, required: true },
  admissionNumber: { type: String, required: true },
  className: { type: String, required: true },
  section: { type: String, required: true },
  academicYearName: { type: String, required: true },
  templateId: { type: Schema.Types.ObjectId, ref: "CertificateTemplate", required: true },
  templateName: { type: String, required: true },
  templateCode: { type: String, required: true },
  bodySnapshot: { type: String, required: true },
  issueDate: { type: Date, required: true },
  purpose: { type: String, trim: true, maxlength: 1000 },
  remarks: { type: String, trim: true, maxlength: 2000 },
  status: { type: String, enum: ["draft", "issued", "revoked"], default: "draft", index: true },
  issuedAt: { type: Date, default: null },
  issuedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  revokedAt: { type: Date, default: null },
  revokedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  revocationReason: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true, versionKey: false });

certificateSchema.index({ studentId: 1, createdAt: -1 });
certificateSchema.index({ status: 1, issueDate: -1 });
export type CertificateDocument = InferSchemaType<typeof certificateSchema>;
const Certificate = (mongoose.models.Certificate as Model<CertificateDocument>) || mongoose.model<CertificateDocument>("Certificate", certificateSchema);
export default Certificate;
