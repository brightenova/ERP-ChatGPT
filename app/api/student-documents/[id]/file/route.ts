import { randomUUID } from "crypto";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { getR2Client, r2Bucket } from "@/lib/r2";
import StudentDocument from "@/models/StudentDocument";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

export async function POST(request: NextRequest, context: Context) {
  try {
    const actor = await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid document identifier." }, { status: 400 });
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Select a file to upload." }, { status: 400 });
    if (!ALLOWED_TYPES[file.type]) return NextResponse.json({ error: "Only PDF, JPEG and PNG files are allowed." }, { status: 415 });
    if (file.size < 1 || file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "File size must be between 1 byte and 10 MB." }, { status: 413 });
    await connectToDatabase();
    const document = await StudentDocument.findById(id).select("+storageKey");
    if (!document) return NextResponse.json({ error: "Student document not found." }, { status: 404 });
    const client = getR2Client();
    const bucket = r2Bucket!;
    const key = `student-documents/${document.studentId.toString()}/${id}/${randomUUID()}.${ALLOWED_TYPES[file.type]}`;
    const body = Buffer.from(await file.arrayBuffer());
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: file.type, ContentLength: file.size }));
    const oldKey = document.storageKey;
    document.storageKey = key;
    document.originalFilename = file.name.replace(/[\\/\\r\\n]/g, "_").slice(0, 255);
    document.mimeType = file.type;
    document.fileSize = file.size;
    if (document.status === "requested") { document.status = "received"; document.receivedAt = new Date(); }
    await document.save();
    if (oldKey) await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: oldKey })).catch(() => undefined);
    await writeAuditLog({ action: "student_document_file_uploaded", module: "certificates", recordId: id, metadata: { fileSize: file.size, mimeType: file.type, uploadedBy: actor.id } });
    return NextResponse.json({ document: { id: document._id, originalFilename: document.originalFilename, mimeType: document.mimeType, fileSize: document.fileSize, status: document.status } });
  } catch (error) { return apiError(error); }
}

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid document identifier." }, { status: 400 });
    await connectToDatabase();
    const document = await StudentDocument.findById(id).select("+storageKey");
    if (!document) return NextResponse.json({ error: "Student document not found." }, { status: 404 });
    if (!document.storageKey) return NextResponse.json({ error: "No file is attached to this document." }, { status: 404 });
    const client = getR2Client();
    const filename = (document.originalFilename || "student-document").replace(/["\\r\\n]/g, "_");
    const url = await getSignedUrl(client, new GetObjectCommand({ Bucket: r2Bucket!, Key: document.storageKey, ResponseContentDisposition: `attachment; filename="${filename}"` }), { expiresIn: 60 });
    await writeAuditLog({ action: "student_document_file_downloaded", module: "certificates", recordId: id, metadata: { fileSize: document.fileSize ?? 0 } });
    return NextResponse.json({ url, expiresIn: 60 });
  } catch (error) { return apiError(error); }
}
