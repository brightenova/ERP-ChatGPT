import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Notice from "@/models/Notice";
import SchoolClass from "@/models/SchoolClass";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  category: z.enum(["general", "events", "fees", "examinations", "staff", "admissions", "hostel"]).optional(),
  body: z.string().trim().min(1).max(10000).optional(),
  audience: z.enum(["all_students_staff", "students", "parents", "staff", "class", "hostel"]).optional(),
  classId: z.string().refine(Types.ObjectId.isValid).nullable().optional(),
  status: z.enum(["draft", "scheduled", "published", "archived"]).optional(),
  publishAt: z.coerce.date().nullable().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  isPinned: z.boolean().optional(),
}).refine(value => Object.keys(value).length > 0, { message: "Provide at least one field." });

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("notices");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid notice identifier." }, { status: 400 });
    await connectToDatabase();
    const notice = await Notice.findById(id).lean();
    if (!notice) return NextResponse.json({ error: "Notice not found." }, { status: 404 });
    return NextResponse.json({ notice });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("notices");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid notice identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid notice update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const current = await Notice.findById(id);
    if (!current) return NextResponse.json({ error: "Notice not found." }, { status: 404 });
    if (current.status === "archived") return NextResponse.json({ error: "Archived notices cannot be edited." }, { status: 409 });
    if (current.status === "published" && (parsed.data.title || parsed.data.body || parsed.data.audience || parsed.data.classId || parsed.data.category)) {
      return NextResponse.json({ error: "Published notice content is locked. Archive it and create a revised notice." }, { status: 409 });
    }
    const update = { ...parsed.data } as Record<string, unknown>;
    const audience = (update.audience as string | undefined) || current.audience;
    const requestedClassId = Object.prototype.hasOwnProperty.call(update, "classId") ? update.classId as string | null : current.classId?.toString() || null;
    if (audience === "class" && !requestedClassId) return NextResponse.json({ error: "Select a class for class-specific notices." }, { status: 400 });
    if (audience !== "class" && update.classId) return NextResponse.json({ error: "A class can only be selected for class-specific notices." }, { status: 400 });
    const classId = audience === "class" ? requestedClassId : null;
    if (classId) {
      const found = await SchoolClass.findOne({ _id: classId, isActive: true }).lean();
      if (!found) return NextResponse.json({ error: "Active class not found." }, { status: 404 });
      update.classId = found._id;
      update.className = found.name;
      update.audienceLabel = found.name;
    } else if (update.audience) {
      update.classId = null;
      update.className = null;
      update.audienceLabel = ({
        all_students_staff: "All students & staff", students: "Students", parents: "Parents & guardians",
        staff: "Teaching & administrative staff", hostel: "Hostel residents",
      } as Record<string, string>)[audience];
    }
    const publishAt = Object.prototype.hasOwnProperty.call(update, "publishAt") ? update.publishAt as Date | null : current.publishAt;
    const nextStatus = (update.status as string | undefined) || current.status;
    if (nextStatus === "scheduled" && (!publishAt || publishAt <= new Date())) return NextResponse.json({ error: "Scheduled notices require a future publication date and time." }, { status: 400 });
    if (nextStatus === "published" && publishAt && publishAt > new Date()) return NextResponse.json({ error: "A future notice must remain scheduled." }, { status: 400 });
    const expiresAt = Object.prototype.hasOwnProperty.call(update, "expiresAt") ? update.expiresAt as Date | null : current.expiresAt;
    if (expiresAt && publishAt && expiresAt <= publishAt) return NextResponse.json({ error: "Expiry must be later than publication." }, { status: 400 });
    if (nextStatus === "published" && expiresAt && expiresAt <= new Date()) return NextResponse.json({ error: "Expiry must be in the future." }, { status: 400 });
    if (nextStatus === "published" && current.status !== "published") update.publishedAt = new Date();
    if (nextStatus === "archived") update.archivedAt = new Date();
    if (nextStatus === "draft") { update.publishedAt = null; update.archivedAt = null; update.publishAt = null; }
    if (nextStatus === "scheduled") { update.publishedAt = null; update.archivedAt = null; }
    const allowed = new Set(["draft:scheduled", "draft:published", "draft:archived", "scheduled:draft", "scheduled:published", "scheduled:archived", "published:archived"]);
    if (nextStatus !== current.status && !allowed.has(`${current.status}:${nextStatus}`)) return NextResponse.json({ error: "Invalid notice status transition." }, { status: 409 });
    Object.assign(current, update);
    await current.save();
    await writeAuditLog({ action: "notice_updated", module: "notices", recordId: id, metadata: { fields: Object.keys(parsed.data).join(","), status: current.status } });
    return NextResponse.json({ notice: current });
  } catch (error) { return apiError(error); }
}
