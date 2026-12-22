import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const adminNoteSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  content: { type: String, required: true, trim: true, maxlength: 20000 },
  isPinned: { type: Boolean, default: false, index: true },
  authorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
}, { timestamps: true, versionKey: false });

adminNoteSchema.index({ updatedAt: -1 });
export type AdminNoteDocument = InferSchemaType<typeof adminNoteSchema>;
const AdminNote = (mongoose.models.AdminNote as Model<AdminNoteDocument>) || mongoose.model<AdminNoteDocument>("AdminNote", adminNoteSchema);
export default AdminNote;
