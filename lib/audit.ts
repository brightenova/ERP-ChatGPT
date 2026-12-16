import "server-only";
import { auth } from "@/lib/auth";
import { connectToDatabase } from "@/lib/db";
import AuditLog from "@/models/AuditLog";

type AuditInput = {
  action: string;
  module: string;
  recordId?: string;
  metadata?: Record<string, string | number | boolean | null>;
  ipAddress?: string;
  userAgent?: string;
};

export async function writeAuditLog(input: AuditInput) {
  const session = await auth();
  if (!session?.user?.id || !session.user.role || !session.user.name) {
    throw new Error("UNAUTHENTICATED");
  }
  await connectToDatabase();
  return AuditLog.create({
    actorId: session.user.id,
    actorName: session.user.name,
    actorRole: session.user.role,
    action: input.action,
    module: input.module,
    recordId: input.recordId,
    metadata: input.metadata,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });
}
