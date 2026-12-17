import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const schoolProfileSchema = new Schema({
  singletonKey: { type: String, default: "school", unique: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  code: { type: String, trim: true, uppercase: true, maxlength: 30 },
  affiliation: { type: String, trim: true, maxlength: 160 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 30 },
  website: { type: String, trim: true, maxlength: 200 },
  address: { type: String, trim: true, maxlength: 1000 },
  logoUrl: { type: String, trim: true, maxlength: 1000 },
  principalName: { type: String, trim: true, maxlength: 120 },
}, { timestamps: true, versionKey: false });

export type SchoolProfileDocument = InferSchemaType<typeof schoolProfileSchema>;
const SchoolProfile = (mongoose.models.SchoolProfile as Model<SchoolProfileDocument>) || mongoose.model<SchoolProfileDocument>("SchoolProfile", schoolProfileSchema);
export default SchoolProfile;
