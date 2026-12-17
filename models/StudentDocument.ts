import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const studentDocumentSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true, index: true },
  studentName: { type: String, required: true },
  admissionNumber: { type: String, required: true },
  documentType: { type: String, required: true, trim: true, maxlength: 120 },
  category: { type: String, enum: ["identity", "admission", "academic", "other"], default: "other" },
  status: { type: String, enum: ["requested", "received", "verified", "rejected"], default: "requested", index: true },
  originalFilename: { type: String, trim: true, maxlength: 255 },
  mimeType: { type: String, trim: true, maxlength: 100 },
  fileSize: { type: Number, min: 0 },
  storageKey: { type: String, select: false },
  receivedAt: { type: Date, default: null },
  verifiedAt: { type: Date, default: null },
  notes: { type: String, trim: true, maxlength: 1000 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });

studentDocumentSchema.index({ studentId: 1, documentType: 1 });
export type StudentDocumentRecord = InferSchemaType<typeof studentDocumentSchema>;
const StudentDocument = (mongoose.models.StudentDocument as Model<StudentDocumentRecord>) || mongoose.model<StudentDocumentRecord>("StudentDocument", studentDocumentSchema);
export default StudentDocument;
