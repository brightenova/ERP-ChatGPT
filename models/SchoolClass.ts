import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const schoolClassSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  code: { type: String, trim: true, uppercase: true, maxlength: 20 },
  displayOrder: { type: Number, default: 0, min: 0 },
  sections: {
    type: [{ type: String, trim: true, uppercase: true, maxlength: 20 }],
    default: [],
    validate: {
      validator: (sections: string[]) => new Set(sections).size === sections.length,
      message: "Section names must be unique within a class.",
    },
  },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true, versionKey: false });

schoolClassSchema.index({ name: 1 }, { unique: true });
export type SchoolClassDocument = InferSchemaType<typeof schoolClassSchema>;
const SchoolClass = (mongoose.models.SchoolClass as Model<SchoolClassDocument>) || mongoose.model<SchoolClassDocument>("SchoolClass", schoolClassSchema);
export default SchoolClass;
