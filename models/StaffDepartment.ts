import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const staffDepartmentSchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  designations: { type: [String], default: [] },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true, versionKey: false });

staffDepartmentSchema.index({ name: "text" });
export type StaffDepartmentDocument = InferSchemaType<typeof staffDepartmentSchema>;
const StaffDepartment = (mongoose.models.StaffDepartment as Model<StaffDepartmentDocument>) || mongoose.model<StaffDepartmentDocument>("StaffDepartment", staffDepartmentSchema);
export default StaffDepartment;
