import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const certificateTemplateSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20, unique: true },
  description: { type: String, trim: true, maxlength: 500 },
  bodyTemplate: { type: String, required: true, trim: true, maxlength: 10000 },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true, versionKey: false });

export type CertificateTemplateDocument = InferSchemaType<typeof certificateTemplateSchema>;
const CertificateTemplate = (mongoose.models.CertificateTemplate as Model<CertificateTemplateDocument>) || mongoose.model<CertificateTemplateDocument>("CertificateTemplate", certificateTemplateSchema);
export default CertificateTemplate;
