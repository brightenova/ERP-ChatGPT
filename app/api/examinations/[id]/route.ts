import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Examination from "@/models/Examination";
import ExamResult from "@/models/ExamResult";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
}).refine(value=>Object.keys(value).length>0,{message:"Provide at least one field."});

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("examinations");
    const {id}=await context.params;
    if(!Types.ObjectId.isValid(id)) return NextResponse.json({error:"Invalid examination identifier."},{status:400});
    await connectToDatabase();
    const examination=await Examination.findById(id).lean();
    if(!examination) return NextResponse.json({error:"Examination not found."},{status:404});
    return NextResponse.json({examination});
  } catch(error){return apiError(error);}
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("examinations");
    const {id}=await context.params;
    if(!Types.ObjectId.isValid(id)) return NextResponse.json({error:"Invalid examination identifier."},{status:400});
    const parsed=schema.safeParse(await request.json());
    if(!parsed.success) return NextResponse.json({error:"Invalid examination update.",details:parsed.error.flatten()},{status:400});
    await connectToDatabase();
    const examination=await Examination.findById(id);
    if(!examination) return NextResponse.json({error:"Examination not found."},{status:404});
    if(examination.status==="published") return NextResponse.json({error:"Published examinations cannot be edited."},{status:409});
    const start=parsed.data.startDate || examination.startDate;
    const end=parsed.data.endDate || examination.endDate;
    if(end<start) return NextResponse.json({error:"End date must not be before start date."},{status:400});
    Object.assign(examination,parsed.data);
    await examination.save();
    await writeAuditLog({action:"examination_updated",module:"examinations",recordId:id});
    return NextResponse.json({examination});
  } catch(error){return apiError(error);}
}
