import mongoose,{Schema,type InferSchemaType,type Model} from "mongoose";
const allocationSchema=new Schema({
 allocationNumber:{type:String,required:true,unique:true},studentId:{type:Schema.Types.ObjectId,ref:"Student",required:true,index:true},
 studentName:{type:String,required:true},admissionNumber:{type:String,required:true},className:{type:String,required:true},section:{type:String,required:true},
 hostelId:{type:Schema.Types.ObjectId,ref:"Hostel",required:true,index:true},hostelName:{type:String,required:true},
 roomId:{type:Schema.Types.ObjectId,ref:"HostelRoom",required:true,index:true},roomNumber:{type:String,required:true},
 bedNumber:{type:Number,required:true,min:1},academicYearId:{type:Schema.Types.ObjectId,ref:"AcademicYear",required:true},academicYearName:{type:String,required:true},
 startDate:{type:Date,required:true},endDate:{type:Date},status:{type:String,enum:["active","transferred","checked_out"],default:"active",index:true},
 notes:{type:String,trim:true,maxlength:1000},allocatedBy:{type:Schema.Types.ObjectId,ref:"User",required:true},
 checkedOutAt:{type:Date},checkoutReason:{type:String,trim:true,maxlength:500}
},{timestamps:true,versionKey:false});
allocationSchema.index({roomId:1,bedNumber:1},{unique:true,partialFilterExpression:{status:"active"}});
allocationSchema.index({studentId:1},{unique:true,partialFilterExpression:{status:"active"}});
export type HostelAllocationDocument=InferSchemaType<typeof allocationSchema>;
const HostelAllocation=(mongoose.models.HostelAllocation as Model<HostelAllocationDocument>)||mongoose.model<HostelAllocationDocument>("HostelAllocation",allocationSchema);
export default HostelAllocation;
