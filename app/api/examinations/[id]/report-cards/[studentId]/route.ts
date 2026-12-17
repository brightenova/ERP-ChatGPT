import {NextRequest,NextResponse} from "next/server";
import {Types} from "mongoose";
import {connectToDatabase} from "@/lib/db";
import {requirePermission} from "@/lib/permissions";
import {apiError} from "@/lib/api-response";
import Examination from "@/models/Examination";
import ExamResult from "@/models/ExamResult";

export const runtime="nodejs";
type Context={params:Promise<{id:string;studentId:string}>};

export async function GET(_request:NextRequest,context:Context){
 try{
  await requirePermission("examinations");
  const {id,studentId}=await context.params;
  if(!Types.ObjectId.isValid(id)||!Types.ObjectId.isValid(studentId)) return NextResponse.json({error:"Invalid examination or student identifier."},{status:400});
  await connectToDatabase();
  const exam=await Examination.findById(id).lean();
  if(!exam) return NextResponse.json({error:"Examination not found."},{status:404});
  if(exam.status!=="published") return NextResponse.json({error:"Report cards are available after publication."},{status:409});
  const result=await ExamResult.findOne({examinationId:id,studentId}).lean();
  if(!result) return NextResponse.json({error:"Result not found."},{status:404});
  const rankingRows=await ExamResult.find({examinationId:id,classId:result.classId,section:result.section}).sort({totalObtained:-1}).select("totalObtained").lean();
  const rank=rankingRows.findIndex(row=>row.totalObtained===result.totalObtained)+1;
  return NextResponse.json({reportCard:{school:"Brighton Academy",examination:exam.name,examType:exam.examType,academicYear:result.academicYearId,className:result.className,section:result.section,studentName:result.studentName,admissionNumber:result.admissionNumber,rollNumber:result.rollNumber,subjects:result.subjectMarks,totalObtained:result.totalObtained,totalMaximum:result.totalMaximum,percentage:result.percentage,grade:result.grade,result:result.result,classRank:rank,publishedAt:exam.publishedAt}});
 }catch(error){return apiError(error);}
}
