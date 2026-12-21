import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const invoiceItemSchema = new Schema({
  code: { type: String, required: true },
  name: { type: String, required: true },
  amount: { type: Number, required: true, min: 0 },
}, { _id: false });

const feeInvoiceSchema = new Schema({
  invoiceNumber: { type: String, required: true, unique: true, trim: true },
  studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true, index: true },
  studentName: { type: String, required: true },
  admissionNumber: { type: String, required: true },
  classId: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true },
  className: { type: String, required: true },
  section: { type: String, required: true },
  academicYearId: { type: Schema.Types.ObjectId, ref: "AcademicYear", required: true, index: true },
  academicYearName: { type: String, required: true },
  feeStructureId: { type: Schema.Types.ObjectId, ref: "FeeStructure", required: true },
  feeStructureName: { type: String, required: true },
  billingPeriod: { type: String, required: true, trim: true, maxlength: 20 },
  items: { type: [invoiceItemSchema], required: true },
  totalAmount: { type: Number, required: true, min: 0 },
  paidAmount: { type: Number, default: 0, min: 0 },
  dueAmount: { type: Number, required: true, min: 0 },
  dueDate: { type: Date, required: true },
  status: { type: String, enum: ["unpaid", "partial", "paid", "overdue"], default: "unpaid", index: true },
}, { timestamps: true, versionKey: false });

feeInvoiceSchema.index({ studentId: 1, feeStructureId: 1, billingPeriod: 1 }, { unique: true, name: "student_fee_structure_period_unique" });
export type FeeInvoiceDocument = InferSchemaType<typeof feeInvoiceSchema>;
const FeeInvoice = (mongoose.models.FeeInvoice as Model<FeeInvoiceDocument>) || mongoose.model<FeeInvoiceDocument>("FeeInvoice", feeInvoiceSchema);
export default FeeInvoice;
