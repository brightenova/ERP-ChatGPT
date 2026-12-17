import { NextRequest,NextResponse } from "next/server";
import {Types} from "mongoose";
import {connectToDatabase} from "@/lib/db";
import {requirePermission} from "@/lib/permissions";
import {apiError} from "@/lib/api-response";
import {writeAuditLog} from "@/lib/audit";
import Examination from "@/models/Examination";
import ExamResult from "@/models/ExamResult";
import Student from "@/models/Student";

export const runtime="nodejs";
type Context={params:Promise<{id:string}>};

export async function POST(_request:NextRequest,context:Context){
 try{
  await requirePermission("examinations");
  const {id}=await context.params;
  if(!Types.ObjectId.isValid(id)) return NextResponse.json({error:"Invalid examination identifier."},{status:400});
  await connectToDatabase();
  const exam=await Examination.findById(id);
  if(!exam) return NextResponse.json({error:"Examination not found."},{status:404});
  if(exam.status==="published") return NextResponse.json({examination:exam,alreadyPublished:true});
  const [students,resultCount]=await Promise.all([
   Student.countDocuments({classId:exam.classId,academicYearId:exam.academicYearId,status:"active"}),
   ExamResult.countDocuments({examinationId:id}),
  ]);
  if(students===0 || resultCount!==students) return NextResponse.json({error:"Enter results for every active student in the class before publishing.",students,resultCount},{status:409});
  exam.status="published"; exam.publishedAt=new Date(); await exam.save();
  await writeAuditLog({action:"examination_results_published",module:"examinations",recordId:id,metadata:{studentCount:resultCount}});
  return NextResponse.json({examination:exam});
 }catch(error){return apiError(error);}
}
