import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const markSchema = new Schema({
  subjectCode: { type: String, required: true },
  subjectName: { type: String, required: true },
  obtainedMarks: { type: Number, required: true, min: 0 },
  maxMarks: { type: Number, required: true, min: 1 },
  passMarks: { type: Number, required: true, min: 0 },
  isPassed: { type: Boolean, required: true },
}, { _id: false });

const examResultSchema = new Schema({
  examinationId: { type: Schema.Types.ObjectId, ref: "Examination", required: true, index: true },
  studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true, index: true },
  studentName: { type: String, required: true },
  admissionNumber: { type: String, required: true },
  rollNumber: { type: String },
  classId: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true, index: true },
  className: { type: String, required: true },
  section: { type: String, required: true },
  academicYearId: { type: Schema.Types.ObjectId, ref: "AcademicYear", required: true },
  subjectMarks: { type: [markSchema], required: true },
  totalObtained: { type: Number, required: true, min: 0 },
  totalMaximum: { type: Number, required: true, min: 1 },
  percentage: { type: Number, required: true, min: 0, max: 100 },
  grade: { type: String, required: true },
  result: { type: String, enum: ["pass", "fail"], required: true },
}, { timestamps: true, versionKey: false });

examResultSchema.index({ examinationId: 1, studentId: 1 }, { unique: true });
examResultSchema.index({ examinationId: 1, classId: 1, totalObtained: -1 });
export type ExamResultDocument = InferSchemaType<typeof examResultSchema>;
const ExamResult = (mongoose.models.ExamResult as Model<ExamResultDocument>) || mongoose.model<ExamResultDocument>("ExamResult", examResultSchema);
export default ExamResult;
