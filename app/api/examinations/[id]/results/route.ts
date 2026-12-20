import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Examination from "@/models/Examination";
import ExamResult from "@/models/ExamResult";
import Student from "@/models/Student";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema=z.object({results:z.array(z.object({
  studentId:z.string().refine(Types.ObjectId.isValid),
  marks:z.array(z.object({subjectCode:z.string().trim().min(1).max(20),obtainedMarks:z.number().finite().min(0)})).min(1).max(40),
})).min(1).max(500)});

export async function GET(_request:NextRequest,context:Context){
 try{
  await requirePermission("examinations");
  const {id}=await context.params;
  if(!Types.ObjectId.isValid(id)) return NextResponse.json({error:"Invalid examination identifier."},{status:400});
  await connectToDatabase();
  const results=await ExamResult.find({examinationId:id}).sort({className:1,section:1,studentName:1}).lean();
  return NextResponse.json({results});
 }catch(error){return apiError(error);}
}

export async function POST(request:NextRequest,context:Context){
 try{
  await requirePermission("examinations");
  const {id}=await context.params;
  if(!Types.ObjectId.isValid(id)) return NextResponse.json({error:"Invalid examination identifier."},{status:400});
  const parsed=schema.safeParse(await request.json());
  if(!parsed.success) return NextResponse.json({error:"Invalid marks submission.",details:parsed.error.flatten()},{status:400});
  const ids=parsed.data.results.map(r=>r.studentId);
  if(new Set(ids).size!==ids.length) return NextResponse.json({error:"A student can appear only once per submission."},{status:400});
  await connectToDatabase();
  const exam=await Examination.findById(id).lean();
  if(!exam) return NextResponse.json({error:"Examination not found."},{status:404});
  if(exam.status==="published") return NextResponse.json({error:"Results are published and locked."},{status:409});
  const students=await Student.find({_id:{$in:ids},classId:exam.classId,academicYearId:exam.academicYearId,status:"active"}).lean();
  if(students.length!==ids.length) return NextResponse.json({error:"One or more students are not active in this examination's class and academic year."},{status:400});
  const subjectMap=new Map(exam.subjects.map(s=>[s.code,{...s}]));
  const ops=[];
  for(const entry of parsed.data.results){
   const student=students.find(s=>s._id.toString()===entry.studentId)!;
   const codes=entry.marks.map(m=>m.subjectCode.toUpperCase());
   if(new Set(codes).size!==codes.length || codes.length!==exam.subjects.length || exam.subjects.some(s=>!codes.includes(s.code))) return NextResponse.json({error:"Every student must have exactly one mark for each examination subject."},{status:400});
   const marks=entry.marks.map(m=>{
    const subject=subjectMap.get(m.subjectCode.toUpperCase())!;
    if(m.obtainedMarks>subject.maxMarks) throw new Error("MARKS_EXCEED_MAXIMUM");
    return {subjectCode:subject.code,subjectName:subject.name,obtainedMarks:m.obtainedMarks,maxMarks:subject.maxMarks,passMarks:subject.passMarks,isPassed:m.obtainedMarks>=subject.passMarks};
   });
   const totalObtained=marks.reduce((sum,m)=>sum+m.obtainedMarks,0);
   const totalMaximum=marks.reduce((sum,m)=>sum+m.maxMarks,0);
   const percentage=Number((totalObtained/totalMaximum*100).toFixed(2));
   const grade=exam.gradingScale.find(g=>percentage>=g.minPercentage && percentage<=g.maxPercentage)?.grade || "N/A";
   const result: "pass" | "fail" = marks.every(m=>m.isPassed) ? "pass" : "fail";
   ops.push({updateOne:{filter:{examinationId:exam._id,studentId:student._id},update:{$set:{
    examinationId:exam._id,studentId:student._id,studentName:student.name,admissionNumber:student.admissionNumber,rollNumber:student.rollNumber,
    classId:student.classId,className:student.className,section:student.section,academicYearId:student.academicYearId,
    subjectMarks:marks,totalObtained,totalMaximum,percentage,grade,result,
   }},upsert:true}});
  }
  // Use the native collection bulk writer: the nested subjectMarks array is a
  // plain MongoDB document array, while Mongoose types it as a DocumentArray.
  // The operations are constructed from validated exam/student records above.
  if(ops.length) await ExamResult.collection.bulkWrite(ops as never);
  await writeAuditLog({action:"examination_marks_saved",module:"examinations",recordId:id,metadata:{studentCount:ops.length}});
  return NextResponse.json({success:true,saved:ops.length});
 }catch(error){
  if(error instanceof Error && error.message==="MARKS_EXCEED_MAXIMUM") return NextResponse.json({error:"Obtained marks cannot exceed the subject maximum."},{status:400});
  return apiError(error);
 }
}
