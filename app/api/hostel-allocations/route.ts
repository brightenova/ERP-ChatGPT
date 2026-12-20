import {NextRequest,NextResponse} from "next/server";
import {Types} from "mongoose";
import {z} from "zod";
import {connectToDatabase} from "@/lib/db";
import {requirePermission} from "@/lib/permissions";
import {apiError} from "@/lib/api-response";
import {writeAuditLog} from "@/lib/audit";
import {nextNumber} from "@/lib/numbering";
import Student from "@/models/Student";
import Hostel from "@/models/Hostel";
import HostelRoom from "@/models/HostelRoom";
import AcademicYear from "@/models/AcademicYear";
import HostelAllocation from "@/models/HostelAllocation";

export const runtime="nodejs";

const schema=z.object({
  studentId:z.string().refine(Types.ObjectId.isValid),
  roomId:z.string().refine(Types.ObjectId.isValid),
  bedNumber:z.number().int().min(1),
  academicYearId:z.string().refine(Types.ObjectId.isValid),
  startDate:z.coerce.date().optional(),
  notes:z.string().max(1000).optional()
});

function escapeRegex(value:string){
  return value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
}

export async function GET(req:NextRequest){
  try{
    await requirePermission("hostel");
    await connectToDatabase();
    const q=req.nextUrl.searchParams;
    const f:Record<string,unknown>={};
    for(const k of ["studentId","hostelId","roomId"]){
      const v=q.get(k);
      if(v){
        if(!Types.ObjectId.isValid(v))return NextResponse.json({error:"Invalid filter."},{status:400});
        f[k]=v;
      }
    }
    const status=q.get("status");
    if(status){
      if(!["active","transferred","checked_out"].includes(status))return NextResponse.json({error:"Invalid status."},{status:400});
      f.status=status;
    }
    const search=(q.get("search")||"").trim().slice(0,100);
    if(search){
      const pattern=new RegExp(escapeRegex(search),"i");
      f.$or=["studentName","admissionNumber","allocationNumber","roomNumber","hostelName","className","section","academicYearName"].map(field=>({[field]:pattern}));
    }
    const rawPage=Number(q.get("page")||1);
    const rawPageSize=Number(q.get("pageSize")||20);
    const page=Number.isFinite(rawPage)?Math.max(1,Math.floor(rawPage)):1;
    const pageSize=Number.isFinite(rawPageSize)?Math.min(100,Math.max(1,Math.floor(rawPageSize))):20;
    const [allocations,total]=await Promise.all([
      HostelAllocation.find(f).sort({createdAt:-1}).skip((page-1)*pageSize).limit(pageSize).lean(),
      HostelAllocation.countDocuments(f)
    ]);
    await writeAuditLog({action:"hostel_allocations_list_viewed",module:"hostel"});
    return NextResponse.json({allocations,pagination:{page,pageSize,total,pages:Math.ceil(total/pageSize)}});
  }catch(e){
    return apiError(e);
  }
}

export async function POST(req:NextRequest){
  try{
    const actor=await requirePermission("hostel");
    const p=schema.safeParse(await req.json());
    if(!p.success)return NextResponse.json({error:"Invalid allocation data.",details:p.error.flatten()},{status:400});
    await connectToDatabase();
    const [student,room,year]=await Promise.all([
      Student.findOne({_id:p.data.studentId,status:"active"}).lean(),
      HostelRoom.findOne({_id:p.data.roomId,isActive:true}).lean(),
      AcademicYear.findOne({_id:p.data.academicYearId,status:{$ne:"completed"}}).lean()
    ]);
    if(!student)return NextResponse.json({error:"Active student not found."},{status:404});
    if(!room)return NextResponse.json({error:"Active room not found."},{status:404});
    if(!year)return NextResponse.json({error:"Academic year not found."},{status:404});
    if(p.data.bedNumber>room.capacity)return NextResponse.json({error:"Bed number exceeds room capacity."},{status:400});
    const hostel=await Hostel.findOne({_id:room.hostelId,isActive:true}).lean();
    if(!hostel)return NextResponse.json({error:"Active hostel not found."},{status:404});
    if((hostel.gender==="boys"&&student.gender!=="male")||(hostel.gender==="girls"&&student.gender!=="female"))return NextResponse.json({error:"Student gender does not match this hostel."},{status:400});
    const allocationNumber=await nextNumber("HST");
    const allocation=await HostelAllocation.create({
      allocationNumber,
      studentId:student._id,
      studentName:student.name,
      admissionNumber:student.admissionNumber,
      className:student.className,
      section:student.section,
      hostelId:hostel._id,
      hostelName:hostel.name,
      roomId:room._id,
      roomNumber:room.roomNumber,
      bedNumber:p.data.bedNumber,
      academicYearId:year._id,
      academicYearName:year.name,
      startDate:p.data.startDate||new Date(),
      notes:p.data.notes,
      allocatedBy:actor.id
    });
    await writeAuditLog({action:"hostel_student_allocated",module:"hostel",recordId:allocation.id,metadata:{allocationNumber,studentId:student._id.toString(),roomNumber:room.roomNumber}});
    return NextResponse.json({allocation},{status:201});
  }catch(e){
    return apiError(e);
  }
}
