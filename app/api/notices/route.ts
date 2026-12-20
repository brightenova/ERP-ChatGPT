import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { nextNumber } from "@/lib/numbering";
import Notice from "@/models/Notice";
import SchoolClass from "@/models/SchoolClass";

export const runtime = "nodejs";
const schema = z.object({
  title: z.string().trim().min(1).max(180),
  category: z.enum(["general", "events", "fees", "examinations", "staff", "admissions", "hostel"]).default("general"),
  body: z.string().trim().min(1).max(10000),
  audience: z.enum(["all_students_staff", "students", "parents", "staff", "class", "hostel"]),
  classId: z.string().refine(Types.ObjectId.isValid).optional(),
  status: z.enum(["draft", "scheduled", "published"]).default("draft"),
  publishAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
  isPinned: z.boolean().default(false),
});

export async function GET(request: NextRequest) {
  try {
    await requirePermission("notices");
    await connectToDatabase();
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Math.min(100000, Number(params.get("page") || 1)));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") || 20)));
    const filter: Record<string, unknown> = {};
    const search = params.get("search")?.trim().slice(0, 80);
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { title: { $regex: escapedSearch, $options: "i" } },
        { noticeNumber: { $regex: escapedSearch, $options: "i" } },
        { body: { $regex: escapedSearch, $options: "i" } },
      ];
    }
    const category = params.get("category");
    if (category) {
      if (!["general", "events", "fees", "examinations", "staff", "admissions", "hostel"].includes(category)) return NextResponse.json({ error: "Invalid notice category." }, { status: 400 });
      filter.category = category;
    }
    const status = params.get("status");
    if (status) {
      if (!["draft", "scheduled", "published", "archived"].includes(status)) return NextResponse.json({ error: "Invalid notice status." }, { status: 400 });
      filter.status = status;
    }
    const audience = params.get("audience");
    if (audience) {
      if (!["all_students_staff", "students", "parents", "staff", "class", "hostel"].includes(audience)) return NextResponse.json({ error: "Invalid notice audience." }, { status: 400 });
      filter.audience = audience;
    }
    const [notices, total] = await Promise.all([
      Notice.find(filter).sort({ isPinned: -1, createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Notice.countDocuments(filter),
    ]);
    return NextResponse.json({ notices, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("notices");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid notice data.", details: parsed.error.flatten() }, { status: 400 });
    const data = parsed.data;
    if (data.audience === "class" && !data.classId) return NextResponse.json({ error: "Select a class for class-specific notices." }, { status: 400 });
    if (data.audience !== "class" && data.classId) return NextResponse.json({ error: "A class can only be selected for class-specific notices." }, { status: 400 });
    if (data.status === "scheduled" && (!data.publishAt || data.publishAt <= new Date())) return NextResponse.json({ error: "Scheduled notices require a future publication date and time." }, { status: 400 });
    if (data.status === "published" && data.publishAt && data.publishAt > new Date()) return NextResponse.json({ error: "Use scheduled status for a future publication time." }, { status: 400 });
    if (data.expiresAt && data.publishAt && data.expiresAt <= data.publishAt) return NextResponse.json({ error: "Expiry must be later than publication." }, { status: 400 });
    if (data.status === "published" && data.expiresAt && data.expiresAt <= new Date()) return NextResponse.json({ error: "Expiry must be in the future." }, { status: 400 });
    await connectToDatabase();
    let classInfo: { _id: Types.ObjectId; name: string } | null = null;
    if (data.classId) {
      const found = await SchoolClass.findOne({ _id: data.classId, isActive: true }).lean();
      if (!found) return NextResponse.json({ error: "Active class not found." }, { status: 404 });
      classInfo = { _id: found._id, name: found.name };
    }
    const noticeNumber = await nextNumber("NOT");
    const now = new Date();
    const notice = await Notice.create({
      ...data,
      noticeNumber,
      audienceLabel: classInfo ? classInfo.name : ({
        all_students_staff: "All students & staff",
        students: "Students",
        parents: "Parents & guardians",
        staff: "Teaching & administrative staff",
        hostel: "Hostel residents",
        class: "Class",
      } as const)[data.audience],
      classId: classInfo?._id || null,
      className: classInfo?.name || null,
      authorId: user.id,
      authorName: user.name || user.email || "School staff",
      publishedAt: data.status === "published" ? now : null,
      archivedAt: null,
    });
    await writeAuditLog({ action: "notice_created", module: "notices", recordId: notice._id.toString(), metadata: { noticeNumber, status: notice.status, audience: notice.audience } });
    return NextResponse.json({ notice }, { status: 201 });
  } catch (error) { return apiError(error); }
}
