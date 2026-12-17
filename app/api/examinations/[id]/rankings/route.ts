import {NextRequest,NextResponse} from "next/server";
import {Types} from "mongoose";
import {connectToDatabase} from "@/lib/db";
import {requirePermission} from "@/lib/permissions";
import {apiError} from "@/lib/api-response";
import Examination from "@/models/Examination";
import ExamResult from "@/models/ExamResult";

export const runtime="nodejs";
type Context={params:Promise<{id:string}>};

export async function GET(request:NextRequest,context:Context){
 try{
  await requirePermission("examinations");
  const {id}=await context.params;
  if(!Types.ObjectId.isValid(id)) return NextResponse.json({error:"Invalid examination identifier."},{status:400});
  await connectToDatabase();
  const exam=await Examination.findById(id).lean();
  if(!exam) return NextResponse.json({error:"Examination not found."},{status:404});
  if(exam.status!=="published") return NextResponse.json({error:"Rankings are available after results are published."},{status:409});
  const section=request.nextUrl.searchParams.get("section");
  const filter:Record<string,unknown>={examinationId:id};
  if(section) filter.section=section.toUpperCase();
  const results=await ExamResult.find(filter).sort({totalObtained:-1,studentName:1}).lean();
  let previousScore:number|null=null,rank=0;
  const rankings=results.map((result,index)=>{
   if(previousScore===null || result.totalObtained<previousScore) rank=index+1;
   previousScore=result.totalObtained;
   return {...result,rank};
  });
  return NextResponse.json({examination:exam,rankings});
 }catch(error){return apiError(error);}
}
