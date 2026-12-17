import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const staffSchema = new Schema({
  employeeId: { type: String, required: true, unique: true, trim: true },
  fullName: { type: String, required: true, trim: true, maxlength: 120, index: true },
  gender: { type: String, enum: ["male", "female", "other"] },
  dateOfBirth: { type: Date },
  email: { type: String, trim: true, lowercase: true, maxlength: 254, sparse: true, unique: true },
  phone: { type: String, required: true, trim: true, maxlength: 25 },
  alternatePhone: { type: String, trim: true, maxlength: 25 },
  address: { type: String, trim: true, maxlength: 1000 },
  departmentId: { type: Schema.Types.ObjectId, ref: "StaffDepartment", required: true, index: true },
  departmentName: { type: String, required: true, trim: true },
  designation: { type: String, required: true, trim: true, maxlength: 100 },
  employmentType: { type: String, enum: ["full_time", "part_time", "contract"], default: "full_time" },
  joiningDate: { type: Date, required: true },
  qualification: { type: String, trim: true, maxlength: 250 },
  assignedSubjects: { type: [String], default: [] },
  emergencyContactName: { type: String, trim: true, maxlength: 120 },
  emergencyContactPhone: { type: String, trim: true, maxlength: 25 },
  status: { type: String, enum: ["active", "on_leave", "inactive", "resigned"], default: "active", index: true },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, versionKey: false });

staffSchema.index({ fullName: "text", employeeId: "text", email: "text", phone: "text" });
staffSchema.index({ departmentId: 1, status: 1 });
export type StaffDocument = InferSchemaType<typeof staffSchema>;
const Staff = (mongoose.models.Staff as Model<StaffDocument>) || mongoose.model<StaffDocument>("Staff", staffSchema);
export default Staff;
