import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const subjectSchema = new Schema({
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  maxMarks: { type: Number, required: true, min: 1, max: 1000 },
  passMarks: { type: Number, required: true, min: 0 },
}, { _id: false });

const gradeSchema = new Schema({
  grade: { type: String, required: true, trim: true, maxlength: 5 },
  minPercentage: { type: Number, required: true, min: 0, max: 100 },
  maxPercentage: { type: Number, required: true, min: 0, max: 100 },
}, { _id: false });

const examinationSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  examType: { type: String, enum: ["unit_test", "mid_term", "final", "annual", "other"], default: "other" },
  classId: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true, index: true },
  className: { type: String, required: true },
  academicYearId: { type: Schema.Types.ObjectId, ref: "AcademicYear", required: true, index: true },
  academicYearName: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  subjects: { type: [subjectSchema], required: true, validate: (items: unknown[]) => items.length > 0 },
  gradingScale: { type: [gradeSchema], required: true, validate: (items: unknown[]) => items.length > 0 },
  status: { type: String, enum: ["draft", "published"], default: "draft", index: true },
  publishedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });

examinationSchema.index({ name: 1, classId: 1, academicYearId: 1 }, { unique: true });
export type ExaminationDocument = InferSchemaType<typeof examinationSchema>;
const Examination = (mongoose.models.Examination as Model<ExaminationDocument>) || mongoose.model<ExaminationDocument>("Examination", examinationSchema);
export default Examination;
