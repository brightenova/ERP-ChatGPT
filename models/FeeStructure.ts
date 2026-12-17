import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const feeItemSchema = new Schema({
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 30 },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  amount: { type: Number, required: true, min: 0 },
}, { _id: false });

const feeStructureSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  classId: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true, index: true },
  className: { type: String, required: true, trim: true },
  academicYearId: { type: Schema.Types.ObjectId, ref: "AcademicYear", required: true, index: true },
  academicYearName: { type: String, required: true, trim: true },
  frequency: { type: String, enum: ["annual", "term", "monthly", "one_time"], default: "annual" },
  items: { type: [feeItemSchema], required: true, validate: (items: unknown[]) => items.length > 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true, versionKey: false });

feeStructureSchema.index({ name: 1, classId: 1, academicYearId: 1 }, { unique: true });
export type FeeStructureDocument = InferSchemaType<typeof feeStructureSchema>;
const FeeStructure = (mongoose.models.FeeStructure as Model<FeeStructureDocument>) || mongoose.model<FeeStructureDocument>("FeeStructure", feeStructureSchema);
export default FeeStructure;
