import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import StudentDocument from "@/models/StudentDocument";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  status: z.enum(["requested", "received", "verified", "rejected"]),
  notes: z.string().trim().max(1000).optional(),
});
export async function PATCH(request: NextRequest, context: Context) {
  try {
    await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid document identifier." }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid document status update.", details: parsed.error.flatten() }, { status: 400 });
    await connectToDatabase();
    const current = await StudentDocument.findById(id);
    if (!current) return NextResponse.json({ error: "Student document not found." }, { status: 404 });
    if (parsed.data.status === "verified" && current.status !== "received" && current.status !== "verified") return NextResponse.json({ error: "Only received documents can be verified." }, { status: 409 });
    if (parsed.data.status === "received" && current.status === "requested") current.receivedAt = new Date();
    if (parsed.data.status === "verified") current.verifiedAt = new Date();
    current.status = parsed.data.status;
    if (parsed.data.notes !== undefined) current.notes = parsed.data.notes;
    await current.save();
    await writeAuditLog({ action: "student_document_status_updated", module: "certificates", recordId: id, metadata: { status: current.status, admissionNumber: current.admissionNumber } });
    return NextResponse.json({ document: current });
  } catch (error) { return apiError(error); }
}
