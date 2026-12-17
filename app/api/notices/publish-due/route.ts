import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { connectToDatabase } from "@/lib/db";
import Notice from "@/models/Notice";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") || "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!secret || supplied.length !== secret.length || !timingSafeEqual(Buffer.from(supplied), Buffer.from(secret))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    await connectToDatabase();
    const now = new Date();
    const due = await Notice.find({ status: "scheduled", publishAt: { $lte: now }, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }).select("_id noticeNumber").lean();
    if (!due.length) return NextResponse.json({ published: 0 });
    const ids = due.map(item => item._id);
    await Notice.updateMany({ _id: { $in: ids }, status: "scheduled" }, { $set: { status: "published", publishedAt: now } });
    await AuditLog.create(due.map(item => ({
      actorId: null,
      actorName: "System scheduler",
      actorRole: "school_admin",
      action: "notice_auto_published",
      module: "notices",
      recordId: item._id.toString(),
      metadata: { noticeNumber: item.noticeNumber },
    })));
    return NextResponse.json({ published: due.length });
  } catch {
    return NextResponse.json({ error: "Unable to publish scheduled notices." }, { status: 500 });
  }
}
