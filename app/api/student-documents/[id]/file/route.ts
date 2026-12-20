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
const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

function hasValidSignature(type: string, bytes: Buffer): boolean {
  if (type === "application/pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  if (type === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (type === "image/png") {
    return bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  return false;
}

function sanitizeFilename(filename: string): string {
  const basename = filename.split(/[\\/]/).pop() || "student-document";
  return basename.replace(/[\u0000-\u001f\u007f"]/g, "_").slice(0, 255) || "student-document";
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const actor = await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid document identifier." }, { status: 400 });
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Select a file to upload." }, { status: 400 });
    }
    if (!ALLOWED_TYPES[file.type]) {
      return NextResponse.json({ error: "Only PDF, JPEG and PNG files are allowed." }, { status: 415 });
    }
    if (file.size < 1 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File size must be between 1 byte and 10 MB." }, { status: 413 });
    }

    const body = Buffer.from(await file.arrayBuffer());
    if (body.length !== file.size || !hasValidSignature(file.type, body)) {
      return NextResponse.json({ error: "The file contents do not match the selected file type." }, { status: 415 });
    }

    await connectToDatabase();
    const document = await StudentDocument.findById(id).select("+storageKey");
    if (!document) {
      return NextResponse.json({ error: "Student document not found." }, { status: 404 });
    }

    const client = getR2Client();
    const bucket = r2Bucket!;
    const key = `student-documents/${document.studentId.toString()}/${id}/${randomUUID()}.${ALLOWED_TYPES[file.type]}`;
    const oldKey = document.storageKey;
    const originalFilename = sanitizeFilename(file.name);

    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: file.type,
      ContentLength: body.length,
      ContentDisposition: `attachment; filename="${originalFilename}"`,
      CacheControl: "private, no-store",
    }));

    try {
      document.storageKey = key;
      document.originalFilename = originalFilename;
      document.mimeType = file.type;
      document.fileSize = body.length;
      if (document.status === "requested") {
        document.status = "received";
        document.receivedAt = new Date();
      }
      await document.save();
    } catch (saveError) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })).catch(() => undefined);
      throw saveError;
    }

    if (oldKey) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: oldKey })).catch(() => undefined);
    }

    await writeAuditLog({
      action: "student_document_file_uploaded",
      module: "certificates",
      recordId: id,
      metadata: { fileSize: body.length, mimeType: file.type, uploadedBy: actor.id },
    });

    return NextResponse.json({
      document: {
        id: document._id,
        originalFilename: document.originalFilename,
        mimeType: document.mimeType,
        fileSize: document.fileSize,
        status: document.status,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function GET(_request: NextRequest, context: Context) {
  try {
    await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid document identifier." }, { status: 400 });
    }

    await connectToDatabase();
    const document = await StudentDocument.findById(id).select("+storageKey");
    if (!document) {
      return NextResponse.json({ error: "Student document not found." }, { status: 404 });
    }
    if (!document.storageKey) {
      return NextResponse.json({ error: "No file is attached to this document." }, { status: 404 });
    }

    const client = getR2Client();
    const filename = sanitizeFilename(document.originalFilename || "student-document");
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: r2Bucket!,
        Key: document.storageKey,
        ResponseContentDisposition: `attachment; filename="${filename}"`,
        ResponseCacheControl: "private, no-store",
      }),
      { expiresIn: 60 },
    );

    await writeAuditLog({
      action: "student_document_file_downloaded",
      module: "certificates",
      recordId: id,
      metadata: { fileSize: document.fileSize ?? 0 },
    });

    return NextResponse.json({ url, expiresIn: 60 });
  } catch (error) {
    return apiError(error);
  }
}
