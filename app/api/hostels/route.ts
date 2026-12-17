import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import {connectToDatabase} from "@/lib/db";
import {requirePermission} from "@/lib/permissions";
import {apiError} from "@/lib/api-response";
import {writeAuditLog} from "@/lib/audit";
import Hostel from "@/models/Hostel";
import HostelRoom from "@/models/HostelRoom";
const schema=z.object({name:z.string().trim().min(1).max(100),code:z.string().trim().min(1).max(20),gender:z.enum(["boys","girls","mixed"]),address:z.string().max(1000).optional(),wardenName:z.string().max(120).optional(),wardenContact:z.string().max(25).optional(),description:z.string().max(1000).optional()});
export const runtime="nodejs";
export async function GET(){try{await requirePermission("hostel");await connectToDatabase();const hostels=await Hostel.find().sort({name:1}).lean();await writeAuditLog({action:"hostel_list_viewed",module:"hostel"});return NextResponse.json({hostels});}catch(e){return apiError(e);}}
export async function POST(req:NextRequest){try{const actor=await requirePermission("hostel");const p=schema.safeParse(await req.json());if(!p.success)return NextResponse.json({error:"Invalid hostel data.",details:p.error.flatten()},{status:400});await connectToDatabase();const hostel=await Hostel.create(p.data);await writeAuditLog({action:"hostel_created",module:"hostel",recordId:hostel.id,metadata:{code:hostel.code}});return NextResponse.json({hostel},{status:201});}catch(e){return apiError(e);}}
