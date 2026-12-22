import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const attendanceRecordSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
  studentName: { type: String, required: true, trim: true },
  admissionNumber: { type: String, required: true, trim: true },
  rollNumber: { type: String, trim: true },
  status: { type: String, enum: ["present", "absent", "late", "leave"], required: true },
  remarks: { type: String, trim: true, maxlength: 250 },
  markedAt: { type: Date, required: true, default: Date.now },
}, { _id: false });

const attendanceSessionSchema = new Schema({
  classId: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true },
  className: { type: String, required: true, trim: true },
  section: { type: String, required: true, trim: true, uppercase: true },
  academicYearId: { type: Schema.Types.ObjectId, ref: "AcademicYear", required: true },
  academicYearName: { type: String, required: true, trim: true },
  dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  records: { type: [attendanceRecordSchema], default: [] },
  markedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  markedByName: { type: String, required: true, trim: true },
}, { timestamps: true, versionKey: false });

attendanceSessionSchema.index(
  { classId: 1, section: 1, academicYearId: 1, dateKey: 1 },
  { unique: true, name: "attendance_class_section_year_date_unique" }
);
attendanceSessionSchema.index({ dateKey: -1, classId: 1, section: 1 });

export type AttendanceSessionDocument = InferSchemaType<typeof attendanceSessionSchema>;
const AttendanceSession = (mongoose.models.AttendanceSession as Model<AttendanceSessionDocument>) || mongoose.model<AttendanceSessionDocument>("AttendanceSession", attendanceSessionSchema);
export default AttendanceSession;
