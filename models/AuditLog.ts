import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const auditLogSchema = new Schema({
  actorId: { type: Schema.Types.ObjectId, required: true, index: true },
  actorName: { type: String, required: true, maxlength: 100 },
  actorRole: { type: String, required: true, maxlength: 40 },
  action: { type: String, required: true, maxlength: 80 },
  module: { type: String, required: true, maxlength: 40, index: true },
  recordId: { type: String, maxlength: 120 },
  metadata: { type: Schema.Types.Mixed, default: undefined },
  ipAddress: { type: String, maxlength: 64 },
  userAgent: { type: String, maxlength: 500 },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

auditLogSchema.index({ createdAt: -1 });
export type AuditLogDocument = InferSchemaType<typeof auditLogSchema>;
const AuditLog = (mongoose.models.AuditLog as Model<AuditLogDocument>) || mongoose.model<AuditLogDocument>("AuditLog", auditLogSchema);
export default AuditLog;
