import mongoose,{Schema,type InferSchemaType,type Model} from "mongoose";
const roomSchema=new Schema({
 hostelId:{type:Schema.Types.ObjectId,ref:"Hostel",required:true,index:true},hostelName:{type:String,required:true},
 roomNumber:{type:String,required:true,trim:true,uppercase:true},floor:{type:String,trim:true,maxlength:40},
 roomType:{type:String,enum:["standard","dormitory","premium"],default:"standard"},capacity:{type:Number,required:true,min:1,max:100},
 facilities:{type:[String],default:[]},isActive:{type:Boolean,default:true,index:true}
},{timestamps:true,versionKey:false});
roomSchema.index({hostelId:1,roomNumber:1},{unique:true});
export type HostelRoomDocument=InferSchemaType<typeof roomSchema>;
const HostelRoom=(mongoose.models.HostelRoom as Model<HostelRoomDocument>)||mongoose.model<HostelRoomDocument>("HostelRoom",roomSchema);
export default HostelRoom;
