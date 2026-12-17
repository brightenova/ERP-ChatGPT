import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
const hostelSchema = new Schema({
 name:{type:String,required:true,trim:true,maxlength:100}, code:{type:String,required:true,trim:true,uppercase:true,maxlength:20,unique:true},
 gender:{type:String,enum:["boys","girls","mixed"],required:true}, address:{type:String,trim:true,maxlength:1000},
 wardenName:{type:String,trim:true,maxlength:120}, wardenContact:{type:String,trim:true,maxlength:25},
 description:{type:String,trim:true,maxlength:1000}, isActive:{type:Boolean,default:true,index:true}
},{timestamps:true,versionKey:false});
export type HostelDocument=InferSchemaType<typeof hostelSchema>;
const Hostel=(mongoose.models.Hostel as Model<HostelDocument>)||mongoose.model<HostelDocument>("Hostel",hostelSchema);
export default Hostel;
