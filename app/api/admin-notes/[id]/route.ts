import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import AdminNote from "@/models/AdminNote";

export const runtime = "nodejs";
const schema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  content: z.string().trim().min(1).max(20000).optional(),
  isPinned: z.boolean().optional(),
}).refine(value => Object.keys(value).length > 0);

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requireRole(["school_admin"]);
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid note ID." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid note details.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const note = await AdminNote.findByIdAndUpdate(id, { $set: parsed.data }, { new: true, runValidators: true });
    if (!note) return NextResponse.json({ error: "Note not found." }, { status: 404 });
    await writeAuditLog({ action: "admin_note_updated", module: "users", recordId: id });
    return NextResponse.json({ note });
  } catch (error) { return apiError(error); }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    await requireRole(["school_admin"]);
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid note ID." }, { status: 400 });
    await connectToDatabase();
    const note = await AdminNote.findByIdAndDelete(id);
    if (!note) return NextResponse.json({ error: "Note not found." }, { status: 404 });
    await writeAuditLog({ action: "admin_note_deleted", module: "users", recordId: id });
    return NextResponse.json({ success: true });
  } catch (error) { return apiError(error); }
}
