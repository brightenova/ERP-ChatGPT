import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const counterSchema = new Schema({
  key: { type: String, required: true, unique: true },
  sequence: { type: Number, required: true, default: 0, min: 0 },
}, { timestamps: true, versionKey: false });

export type CounterDocument = InferSchemaType<typeof counterSchema>;
const Counter = (mongoose.models.Counter as Model<CounterDocument>) || mongoose.model<CounterDocument>("Counter", counterSchema);
export default Counter;
