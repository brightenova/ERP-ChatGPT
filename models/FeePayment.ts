import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const feePaymentSchema = new Schema({
  receiptNumber: { type: String, required: true, unique: true, trim: true },
  invoiceId: { type: Schema.Types.ObjectId, ref: "FeeInvoice", required: true, index: true },
  studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true, index: true },
  studentName: { type: String, required: true },
  admissionNumber: { type: String, required: true },
  amount: { type: Number, required: true, min: 0.01 },
  paymentMethod: { type: String, enum: ["cash", "cheque", "upi", "bank_transfer"], required: true },
  transactionReference: { type: String, trim: true, maxlength: 100 },
  paidAt: { type: Date, required: true, default: Date.now },
  remarks: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true, versionKey: false });

feePaymentSchema.index({ studentId: 1, paidAt: -1 });
export type FeePaymentDocument = InferSchemaType<typeof feePaymentSchema>;
const FeePayment = (mongoose.models.FeePayment as Model<FeePaymentDocument>) || mongoose.model<FeePaymentDocument>("FeePayment", feePaymentSchema);
export default FeePayment;
