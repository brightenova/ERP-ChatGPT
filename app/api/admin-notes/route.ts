import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import AdminNote from "@/models/AdminNote";

export const runtime = "nodejs";
const schema = z.object({
  title: z.string().trim().min(1).max(160),
  content: z.string().trim().min(1).max(20000),
  isPinned: z.boolean().default(false),
});

export async function GET(request: NextRequest) {
  try {
    await requireRole(["school_admin"]);
    await connectToDatabase();
    const search = request.nextUrl.searchParams.get("search")?.trim().slice(0, 80);
    const filter: Record<string, unknown> = {};
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { title: { $regex: escaped, $options: "i" } },
        { content: { $regex: escaped, $options: "i" } },
      ];
    }
    const notes = await AdminNote.find(filter).sort({ isPinned: -1, updatedAt: -1 }).limit(200).lean();
    return NextResponse.json({ notes });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(["school_admin"]);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a title and note content.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const note = await AdminNote.create({ ...parsed.data, authorId: user.id });
    await writeAuditLog({ action: "admin_note_created", module: "users", recordId: note._id.toString() });
    return NextResponse.json({ note }, { status: 201 });
  } catch (error) { return apiError(error); }
}
