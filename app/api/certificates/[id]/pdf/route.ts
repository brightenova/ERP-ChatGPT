import { NextRequest, NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { isIP } from "node:net";
import { Types } from "mongoose";
import PDFDocument from "pdfkit";
import { connectToDatabase } from "@/lib/db";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import Certificate from "@/models/Certificate";
import SchoolProfile from "@/models/SchoolProfile";
import SystemSettings from "@/models/SystemSettings";

export const runtime = "nodejs";

const MAX_LOGO_BYTES = 1024 * 1024;

function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function renderTemplate(template: string, values: Record<string, string>) {
  return template.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_match, key: string) => values[key] ?? "");
}

function isPublicIp(address: string) {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (isIP(address) === 6) {
    const value = address.toLowerCase();
    return !(
      value === "::" || value === "::1" ||
      value.startsWith("fc") || value.startsWith("fd") ||
      /^fe[89ab]/.test(value) || value.startsWith("::ffff:")
    );
  }
  return false;
}

async function loadSchoolLogo(logoUrl?: string) {
  if (!logoUrl) return null;
  try {
    const url = new URL(logoUrl);
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname) return null;
    const hostname = url.hostname.toLowerCase();
    if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) return null;
    if (isIP(hostname)) return null;
    const addresses = await lookup(hostname, { all: true, verbatim: true });
    if (!addresses.length || addresses.some(item => !isPublicIp(item.address))) return null;

    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(3500) });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "image/png" && contentType !== "image/jpeg") return null;
    const length = Number(response.headers.get("content-length") || 0);
    if (length > MAX_LOGO_BYTES) return null;
    const reader = response.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_LOGO_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks.map(chunk => Buffer.from(chunk)), totalBytes);
    if (bytes.length === 0) return null;
    const png = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if ((contentType === "image/png" && !png) || (contentType === "image/jpeg" && !jpeg)) return null;
    return bytes;
  } catch {
    return null;
  }
}

function makePdf(draw: (doc: PDFKit.PDFDocument, fonts: { regular: string; bold: string }) => void): Promise<Buffer> {
  const regularFontPath = join(process.cwd(), "public", "fonts", "NotoSansDevanagari-Regular.ttf");
  const boldFontPath = join(process.cwd(), "public", "fonts", "NotoSansDevanagari-Bold.ttf");
  const regularFont = existsSync(regularFontPath) ? "SchoolRegular" : "Helvetica";
  const boldFont = existsSync(boldFontPath) ? "SchoolBold" : regularFont === "SchoolRegular" ? regularFont : "Helvetica-Bold";
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 54, bottom: 54, left: 58, right: 58 },
      info: { Title: "School Certificate", Author: "School ERP" },
      compress: true,
    });
    if (regularFont === "SchoolRegular") doc.registerFont("SchoolRegular", regularFontPath);
    if (boldFont === "SchoolBold") doc.registerFont("SchoolBold", boldFontPath);
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    try {
      draw(doc, { regular: regularFont, bold: boldFont });
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("certificates");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid certificate identifier." }, { status: 400 });

    await connectToDatabase();
    const certificate = await Certificate.findById(id).lean();
    if (!certificate) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
    if (certificate.status !== "issued" || !certificate.certificateNumber) {
      return NextResponse.json({ error: "Only issued certificates can be downloaded." }, { status: 409 });
    }
    const certificateNumber = certificate.certificateNumber;

    const [school, settings] = await Promise.all([
      SchoolProfile.findOne({ singletonKey: "school" }).lean(),
      SystemSettings.findOne({ singletonKey: "system" }).lean(),
    ]);
    const schoolName = school?.name || "School";
    const principalName = school?.principalName || settings?.certificates?.defaultSignatory || "Principal";
    const issueDate = formatDate(certificate.issueDate);
    const logo = await loadSchoolLogo(school?.logoUrl || undefined);
    const values: Record<string, string> = {
      studentName: certificate.studentName,
      admissionNumber: certificate.admissionNumber,
      className: certificate.className,
      section: certificate.section,
      academicYear: certificate.academicYearName,
      certificateNumber: certificateNumber,
      issueDate,
      purpose: certificate.purpose || "",
      schoolName,
    };
    const body = renderTemplate(certificate.bodySnapshot, values);
    const pdf = await makePdf((doc, fonts) => {
      const left = doc.page.margins.left;
      const right = doc.page.width - doc.page.margins.right;
      const contentWidth = right - left;
      const pageBottom = doc.page.height - doc.page.margins.bottom;

      // Double-line frame and subtle corner accents.
      doc.lineWidth(2).strokeColor("#9a7b36").rect(30, 30, doc.page.width - 60, doc.page.height - 60).stroke();
      doc.lineWidth(0.7).strokeColor("#c9b77d").rect(37, 37, doc.page.width - 74, doc.page.height - 74).stroke();

      const headerTop = 67;
      if (logo) {
        try {
          doc.image(logo, left + 8, headerTop, { fit: [76, 76], align: "center", valign: "center" });
        } catch {
          // A malformed image is ignored; the certificate remains downloadable.
        }
      }

      const schoolTextX = logo ? left + 96 : left + 12;
      const schoolTextWidth = contentWidth - (logo ? 104 : 24);
      doc.font(fonts.bold).fontSize(20).fillColor("#17365d")
        .text(schoolName.toUpperCase(), schoolTextX, headerTop + 4, { width: schoolTextWidth, align: "center" });
      let headerY = doc.y + 5;
      if (school?.affiliation) {
        doc.font(fonts.regular).fontSize(9).fillColor("#665a43")
          .text(school.affiliation, schoolTextX, headerY, { width: schoolTextWidth, align: "center" });
        headerY = doc.y + 3;
      }
      if (school?.address) {
        doc.font(fonts.regular).fontSize(8).fillColor("#555555")
          .text(school.address, schoolTextX, headerY, { width: schoolTextWidth, align: "center" });
        headerY = doc.y + 2;
      }
      const contact = [school?.phone, school?.email, school?.website].filter(Boolean).join("  |  ");
      if (contact) {
        doc.font(fonts.regular).fontSize(8).fillColor("#555555")
          .text(contact, schoolTextX, headerY, { width: schoolTextWidth, align: "center" });
        headerY = doc.y + 3;
      }

      const dividerY = Math.max(headerTop + 88, headerY + 10);
      doc.lineWidth(1.2).strokeColor("#b08b43").moveTo(left + 12, dividerY).lineTo(right - 12, dividerY).stroke();

      const titleY = dividerY + 25;
      doc.roundedRect(left + 48, titleY, contentWidth - 96, 38, 5).fill("#f4f0e5");
      doc.font(fonts.bold).fontSize(16).fillColor("#17365d")
        .text(certificate.templateName.toUpperCase(), left + 58, titleY + 10, {
          width: contentWidth - 116,
          align: "center",
          lineBreak: false,
          ellipsis: true,
        });

      const bodyTop = titleY + 66;
      const signatureTop = pageBottom - 100;
      const bodyAreaHeight = Math.max(130, signatureTop - bodyTop - 80);
      let bodyFontSize = 12;
      let bodyHeight = 0;
      for (const size of [12, 11, 10, 9]) {
        doc.font(fonts.regular).fontSize(size);
        bodyHeight = doc.heightOfString(body, { width: contentWidth - 42, align: "justify", lineGap: 6 });
        bodyFontSize = size;
        if (bodyHeight <= bodyAreaHeight) break;
      }
      doc.font(fonts.regular).fontSize(bodyFontSize).fillColor("#242424")
        .text(body, left + 21, bodyTop, {
          width: contentWidth - 42,
          align: "justify",
          lineGap: bodyFontSize >= 11 ? 6 : 4,
          height: bodyAreaHeight,
          ellipsis: true,
        });

      const metaY = Math.min(bodyTop + bodyHeight + 28, signatureTop - 62);
      doc.lineWidth(0.6).strokeColor("#d8cba8").moveTo(left + 20, metaY - 10).lineTo(right - 20, metaY - 10).stroke();
      doc.font(fonts.bold).fontSize(8).fillColor("#75613a").text("CERTIFICATE NUMBER", left + 20, metaY, { width: 190 });
      doc.font(fonts.regular).fontSize(10).fillColor("#222222").text(certificateNumber, left + 20, metaY + 14, { width: 190 });
      doc.font(fonts.bold).fontSize(8).fillColor("#75613a").text("DATE OF ISSUE", right - 210, metaY, { width: 190, align: "right" });
      doc.font(fonts.regular).fontSize(10).fillColor("#222222").text(issueDate, right - 210, metaY + 14, { width: 190, align: "right" });

      const signY = pageBottom - 58;
      doc.lineWidth(0.7).strokeColor("#333333");
      doc.moveTo(left + 22, signY).lineTo(left + 190, signY).stroke();
      doc.moveTo(right - 190, signY).lineTo(right - 22, signY).stroke();
      doc.font(fonts.bold).fontSize(9).fillColor("#222222")
        .text(principalName, left + 22, signY + 8, { width: 168, align: "center" });
      doc.font(fonts.regular).fontSize(8).fillColor("#666666")
        .text("Principal", left + 22, signY + 21, { width: 168, align: "center" });
      doc.font(fonts.bold).fontSize(9).fillColor("#222222")
        .text("School Seal", right - 190, signY + 8, { width: 168, align: "center" });
      doc.font(fonts.regular).fontSize(7).fillColor("#777777")
        .text("Official seal / stamp", right - 190, signY + 21, { width: 168, align: "center" });

      doc.font(fonts.regular).fontSize(7).fillColor("#777777")
        .text("Issued electronically by the School Management System", left, pageBottom - 12, { width: contentWidth, align: "center" });
    });

    await writeAuditLog({
      action: "certificate_pdf_downloaded",
      module: "certificates",
      recordId: id,
      metadata: { certificateNumber: certificateNumber, userId: actor.id },
    });
    const safeNumber = certificateNumber.replace(/[^a-zA-Z0-9_-]/g, "-");
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="certificate-${safeNumber}.pdf"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
