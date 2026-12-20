import {NextRequest,NextResponse} from "next/server";
import {Types} from "mongoose";
import {z} from "zod";
import {connectToDatabase} from "@/lib/db";
import {requirePermission} from "@/lib/permissions";
import {apiError} from "@/lib/api-response";
import {writeAuditLog} from "@/lib/audit";
import Hostel from "@/models/Hostel";
import HostelRoom from "@/models/HostelRoom";
import HostelAllocation from "@/models/HostelAllocation";
export const runtime="nodejs";
const patch=z.object({name:z.string().trim().min(1).max(100).optional(),gender:z.enum(["boys","girls","mixed"]).optional(),address:z.string().max(1000).optional(),wardenName:z.string().max(120).optional(),wardenContact:z.string().max(25).optional(),description:z.string().max(1000).optional(),isActive:z.boolean().optional()}).strict();
export async function GET(_:NextRequest,{params}:{params:Promise<{id:string}>}){try{await requirePermission("hostel");const {id}=await params;if(!Types.ObjectId.isValid(id))return NextResponse.json({error:"Invalid hostel ID."},{status:400});await connectToDatabase();const hostel=await Hostel.findById(id).lean();if(!hostel)return NextResponse.json({error:"Hostel not found."},{status:404});const rooms=await HostelRoom.find({hostelId:id}).lean();await writeAuditLog({action:"hostel_viewed",module:"hostel",recordId:id});return NextResponse.json({hostel,rooms});}catch(e){return apiError(e);}}
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){try{await requirePermission("hostel");const {id}=await params;if(!Types.ObjectId.isValid(id))return NextResponse.json({error:"Invalid hostel ID."},{status:400});const p=patch.safeParse(await req.json());if(!p.success)return NextResponse.json({error:"Invalid hostel data."},{status:400});await connectToDatabase();const hasResidents=await HostelAllocation.exists({hostelId:id,status:"active"});if(p.data.isActive===false&&hasResidents)return NextResponse.json({error:"Check out or transfer active residents before deactivating this hostel."},{status:409});if(p.data.gender!==undefined&&hasResidents){const current=await Hostel.findById(id).select("gender").lean();if(current&&current.gender!==p.data.gender&&p.data.gender!=="mixed")return NextResponse.json({error:"Change the hostel gender category only after all current residents have been checked out or transferred."},{status:409});}const hostel=await Hostel.findByIdAndUpdate(id,{$set:p.data},{new:true,runValidators:true});if(!hostel)return NextResponse.json({error:"Hostel not found."},{status:404});if(p.data.isActive===false)await HostelRoom.updateMany({hostelId:id},{$set:{isActive:false}});await writeAuditLog({action:"hostel_updated",module:"hostel",recordId:id});return NextResponse.json({hostel});}catch(e){return apiError(e);}}
