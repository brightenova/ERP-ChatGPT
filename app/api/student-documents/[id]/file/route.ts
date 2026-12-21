import { randomUUID } from "crypto";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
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
function sanitizeFilename(filename: string): string {
  const basename = filename.split(/[\\/]/).pop() || "student-document";
  return basename.replace(/[\\u0000-\\u001f\\u007f"]/g, "_").slice(0, 255) || "student-document";
}
function hasValidSignature(type: string, bytes: Buffer): boolean {
  if (type === "application/pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  return false;
}
type UploadBody = { key?: string; fileName?: string; mimeType?: string; fileSize?: number };
function validSize(size: unknown): size is number { return typeof size === "number" && Number.isInteger(size) && size > 0 && size <= MAX_FILE_SIZE; }

export async function POST(request: NextRequest, context: Context) {
  try {
    await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid document identifier." }, { status: 400 });
    const body = await request.json().catch(() => null) as UploadBody | null;
    if (!body || typeof body.fileName !== "string" || !body.mimeType || !ALLOWED_TYPES[body.mimeType]) return NextResponse.json({ error: "Only PDF, JPEG and PNG files are allowed." }, { status: 415 });
    if (!validSize(body.fileSize)) return NextResponse.json({ error: "File size must be between 1 byte and 10 MB." }, { status: 413 });
    await connectToDatabase();
    const document = await StudentDocument.findById(id).select("_id studentId");
    if (!document) return NextResponse.json({ error: "Student document not found." }, { status: 404 });
    const key = `student-documents/${document.studentId.toString()}/${id}/${randomUUID()}.${ALLOWED_TYPES[body.mimeType]}`;
    const uploadUrl = await getSignedUrl(getR2Client(), new PutObjectCommand({ Bucket: r2Bucket!, Key: key, ContentType: body.mimeType, CacheControl: "private, no-store" }), { expiresIn: 300 });
    return NextResponse.json({ uploadUrl, key, expiresIn: 300 });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const actor = await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid document identifier." }, { status: 400 });
    const body = await request.json().catch(() => null) as UploadBody | null;
    if (!body || typeof body.key !== "string" || typeof body.fileName !== "string" || !body.mimeType || !ALLOWED_TYPES[body.mimeType]) return NextResponse.json({ error: "Invalid upload completion details." }, { status: 400 });
    if (!validSize(body.fileSize)) return NextResponse.json({ error: "File size must be between 1 byte and 10 MB." }, { status: 413 });
    await connectToDatabase();
    const document = await StudentDocument.findById(id).select("+storageKey");
    if (!document) return NextResponse.json({ error: "Student document not found." }, { status: 404 });
    const prefix = `student-documents/${document.studentId.toString()}/${id}/`;
    if (!body.key.startsWith(prefix) || !body.key.endsWith("." + ALLOWED_TYPES[body.mimeType])) return NextResponse.json({ error: "Upload key does not belong to this document." }, { status: 400 });
    const client = getR2Client();
    const head = await client.send(new HeadObjectCommand({ Bucket: r2Bucket!, Key: body.key }));
    if (head.ContentLength !== body.fileSize || head.ContentType !== body.mimeType) {
      await client.send(new DeleteObjectCommand({ Bucket: r2Bucket!, Key: body.key })).catch(() => undefined);
      return NextResponse.json({ error: "Uploaded file details do not match the selected file." }, { status: 415 });
    }
    const first = await client.send(new GetObjectCommand({ Bucket: r2Bucket!, Key: body.key, Range: "bytes=0-7" }));
    const bytes = Buffer.from(await first.Body!.transformToByteArray());
    if (!hasValidSignature(body.mimeType, bytes)) {
      await client.send(new DeleteObjectCommand({ Bucket: r2Bucket!, Key: body.key })).catch(() => undefined);
      return NextResponse.json({ error: "The file contents do not match the selected file type." }, { status: 415 });
    }
    const oldKey = document.storageKey;
    document.storageKey = body.key;
    document.originalFilename = sanitizeFilename(body.fileName);
    document.mimeType = body.mimeType;
    document.fileSize = body.fileSize;
    if (document.status === "requested") { document.status = "received"; document.receivedAt = new Date(); }
    try { await document.save(); } catch (error) {
      await client.send(new DeleteObjectCommand({ Bucket: r2Bucket!, Key: body.key })).catch(() => undefined);
      throw error;
    }
    if (oldKey && oldKey !== body.key) await client.send(new DeleteObjectCommand({ Bucket: r2Bucket!, Key: oldKey })).catch(() => undefined);
    await writeAuditLog({ action: "student_document_file_uploaded", module: "certificates", recordId: id, metadata: { fileSize: body.fileSize, mimeType: body.mimeType, uploadedBy: actor.id } });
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
    const filename = sanitizeFilename(document.originalFilename || "student-document");
    const url = await getSignedUrl(getR2Client(), new GetObjectCommand({ Bucket: r2Bucket!, Key: document.storageKey, ResponseContentDisposition: `attachment; filename="${filename}"`, ResponseCacheControl: "private, no-store" }), { expiresIn: 60 });
    await writeAuditLog({ action: "student_document_file_downloaded", module: "certificates", recordId: id, metadata: { fileSize: document.fileSize ?? 0 } });
    return NextResponse.json({ url, expiresIn: 60 });
  } catch (error) { return apiError(error); }
}
