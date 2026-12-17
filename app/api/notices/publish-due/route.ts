import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import Notice from "@/models/Notice";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const systemActorId = process.env.SYSTEM_AUDIT_ACTOR_ID;
  const authorization = request.headers.get("authorization") || "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const suppliedBuffer = Buffer.from(supplied);
  const secretBuffer = Buffer.from(secret || "");
  if (!secret || suppliedBuffer.length !== secretBuffer.length || !timingSafeEqual(suppliedBuffer, secretBuffer)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!systemActorId || !Types.ObjectId.isValid(systemActorId)) {
    return NextResponse.json({ error: "Scheduler audit actor is not configured." }, { status: 503 });
  }
  try {
    await connectToDatabase();
    const now = new Date();
    const due = await Notice.find({ status: "scheduled", publishAt: { $lte: now }, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }).select("_id noticeNumber").lean();
    if (!due.length) return NextResponse.json({ published: 0 });
    const ids = due.map(item => item._id);
    const result = await Notice.updateMany({ _id: { $in: ids }, status: "scheduled" }, { $set: { status: "published", publishedAt: now } });
    const published = result.modifiedCount;
    if (published) {
      await AuditLog.create(due.slice(0, published).map(item => ({
        actorId: new Types.ObjectId(systemActorId),
        actorName: "System scheduler",
        actorRole: "school_admin",
        action: "notice_auto_published",
        module: "notices",
        recordId: item._id.toString(),
        metadata: { noticeNumber: item.noticeNumber },
      })));
    }
    return NextResponse.json({ published });
  } catch {
    return NextResponse.json({ error: "Unable to publish scheduled notices." }, { status: 500 });
  }
}
