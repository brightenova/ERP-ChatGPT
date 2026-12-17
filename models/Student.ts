import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const studentSchema = new Schema({
  admissionNumber: { type: String, required: true, unique: true, trim: true },
  admissionApplicationId: { type: Schema.Types.ObjectId, ref: "AdmissionApplication", unique: true, sparse: true },
  name: { type: String, required: true, trim: true, maxlength: 120, index: true },
  gender: { type: String, enum: ["male", "female", "other"], required: true },
  dateOfBirth: { type: Date, required: true },
  classId: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true, index: true },
  className: { type: String, required: true, trim: true },
  section: { type: String, required: true, trim: true, uppercase: true },
  academicYearId: { type: Schema.Types.ObjectId, ref: "AcademicYear", required: true, index: true },
  academicYearName: { type: String, required: true, trim: true },
  rollNumber: { type: String, trim: true, maxlength: 30 },
  guardianName: { type: String, required: true, trim: true, maxlength: 120 },
  guardianPhone: { type: String, required: true, trim: true, maxlength: 25 },
  guardianEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
  address: { type: String, required: true, trim: true, maxlength: 1000 },
  admissionDate: { type: Date, required: true, default: Date.now },
  status: { type: String, enum: ["active", "inactive", "withdrawn"], default: "active", index: true },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, versionKey: false });

studentSchema.index({ name: "text", admissionNumber: "text", guardianPhone: "text" });
studentSchema.index({ classId: 1, section: 1, academicYearId: 1 });

export type StudentDocument = InferSchemaType<typeof studentSchema>;
const Student = (mongoose.models.Student as Model<StudentDocument>) || mongoose.model<StudentDocument>("Student", studentSchema);
export default Student;
