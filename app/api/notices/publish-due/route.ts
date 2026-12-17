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
    const actorId = new Types.ObjectId(systemActorId);
    const due = await Notice.find({ status: "scheduled", publishAt: { $lte: now }, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }).select("_id noticeNumber").lean();
    const expired = await Notice.find({ status: { $in: ["scheduled", "published"] }, expiresAt: { $lte: now } }).select("_id noticeNumber").lean();

    const publishedResults = await Promise.all(due.map(async item => {
      const updated = await Notice.findOneAndUpdate(
        { _id: item._id, status: "scheduled", publishAt: { $lte: now }, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
        { $set: { status: "published", publishedAt: now } },
        { new: true, select: "_id" },
      );
      if (!updated) return false;
      await AuditLog.create({
        actorId, actorName: "System scheduler", actorRole: "school_admin",
        action: "notice_auto_published", module: "notices",
        recordId: item._id.toString(), metadata: { noticeNumber: item.noticeNumber },
      });
      return true;
    }));

    const archivedResults = await Promise.all(expired.map(async item => {
      const updated = await Notice.findOneAndUpdate(
        { _id: item._id, status: { $in: ["scheduled", "published"] }, expiresAt: { $lte: now } },
        { $set: { status: "archived", archivedAt: now } },
        { new: true, select: "_id" },
      );
      if (!updated) return false;
      await AuditLog.create({
        actorId, actorName: "System scheduler", actorRole: "school_admin",
        action: "notice_auto_archived", module: "notices",
        recordId: item._id.toString(), metadata: { noticeNumber: item.noticeNumber },
      });
      return true;
    }));

    return NextResponse.json({
      published: publishedResults.filter(Boolean).length,
      archived: archivedResults.filter(Boolean).length,
    });
  } catch {
    return NextResponse.json({ error: "Unable to process scheduled notices." }, { status: 500 });
  }
}
