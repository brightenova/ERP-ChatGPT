import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const noticeSchema = new Schema({
  noticeNumber: { type: String, required: true, unique: true, trim: true },
  title: { type: String, required: true, trim: true, maxlength: 180, index: true },
  category: { type: String, enum: ["general", "events", "fees", "examinations", "staff", "admissions", "hostel"], default: "general", index: true },
  body: { type: String, required: true, trim: true, maxlength: 10000 },
  audience: { type: String, enum: ["all_students_staff", "students", "parents", "staff", "class", "hostel"], required: true, index: true },
  audienceLabel: { type: String, required: true, trim: true, maxlength: 100 },
  classId: { type: Schema.Types.ObjectId, ref: "SchoolClass", default: null, index: true },
  className: { type: String, default: null, trim: true },
  status: { type: String, enum: ["draft", "scheduled", "published", "archived"], default: "draft", index: true },
  publishAt: { type: Date, default: null, index: true },
  publishedAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  isPinned: { type: Boolean, default: false },
  authorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  authorName: { type: String, required: true, trim: true },
  archivedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });

noticeSchema.index({ status: 1, publishAt: 1 });
noticeSchema.index({ title: "text", body: "text", noticeNumber: "text" });
export type NoticeDocument = InferSchemaType<typeof noticeSchema>;
const Notice = (mongoose.models.Notice as Model<NoticeDocument>) || mongoose.model<NoticeDocument>("Notice", noticeSchema);
export default Notice;
