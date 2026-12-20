import { NextRequest, NextResponse } from "next/server";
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

function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
}

function renderTemplate(template: string, values: Record<string, string>) {
  return template.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_match, key: string) => values[key] ?? "");
}

function makePdf(draw: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 58, info: { Title: "School Certificate", Author: "School ERP" } });
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    draw(doc);
    doc.end();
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

    const [school, settings] = await Promise.all([
      SchoolProfile.findOne({ singletonKey: "school" }).lean(),
      SystemSettings.findOne({ singletonKey: "system" }).lean(),
    ]);
    const schoolName = school?.name || "School";
    const principalName = school?.principalName || settings?.certificates?.defaultSignatory || "Principal";
    const issueDate = formatDate(certificate.issueDate);
    const values: Record<string, string> = {
      studentName: certificate.studentName,
      admissionNumber: certificate.admissionNumber,
      className: certificate.className,
      section: certificate.section,
      academicYear: certificate.academicYearName,
      certificateNumber: certificate.certificateNumber,
      issueDate,
      purpose: certificate.purpose || "",
      schoolName,
    };
    const body = renderTemplate(certificate.bodySnapshot, values);
    const pdf = await makePdf(doc => {
      const left = doc.page.margins.left;
      const right = doc.page.width - doc.page.margins.right;
      doc.lineWidth(1.2).strokeColor("#9a7b36").rect(left, 42, right - left, doc.page.height - 84).stroke();
      doc.font("Helvetica-Bold").fontSize(22).fillColor("#183153").text(schoolName.toUpperCase(), left + 24, 78, { width: right - left - 48, align: "center" });
      if (school?.affiliation) doc.font("Helvetica").fontSize(9).fillColor("#555555").text(school.affiliation, { align: "center" });
      if (school?.address) doc.fontSize(8).text(school.address, { align: "center" });
      const contact = [school?.phone, school?.email, school?.website].filter(Boolean).join("  |  ");
      if (contact) doc.fontSize(8).text(contact, { align: "center" });
      doc.moveDown(1.4).strokeColor("#9a7b36").moveTo(left + 30, doc.y).lineTo(right - 30, doc.y).stroke();
      doc.moveDown(2.1);
      doc.font("Helvetica-Bold").fontSize(19).fillColor("#183153").text(certificate.templateName.toUpperCase(), { align: "center" });
      doc.moveDown(1.5);
      doc.font("Helvetica").fontSize(12).fillColor("#222222").text(body, { align: "justify", lineGap: 7 });
      doc.moveDown(1);
      doc.fontSize(11).text(`This is to certify that ${certificate.studentName}, Admission No. ${certificate.admissionNumber}, of Class ${certificate.className} - ${certificate.section}, Academic Year ${certificate.academicYearName}, is recorded in the official school records.`, { align: "justify", lineGap: 6 });
      if (certificate.purpose) {
        doc.moveDown(0.8);
        doc.text(`Purpose: ${certificate.purpose}`, { lineGap: 5 });
      }
      doc.moveDown(2);
      const metaY = Math.min(doc.y, doc.page.height - 220);
      doc.font("Helvetica-Bold").fontSize(9).text("CERTIFICATE NUMBER", left + 18, metaY);
      doc.font("Helvetica").fontSize(10).text(certificate.certificateNumber, left + 18, metaY + 16);
      doc.font("Helvetica-Bold").fontSize(9).text("DATE OF ISSUE", right - 170, metaY);
      doc.font("Helvetica").fontSize(10).text(issueDate, right - 170, metaY + 16);
      const signY = doc.page.height - 155;
      doc.font("Helvetica").fontSize(10).text("____________________________", left + 20, signY, { width: 190, align: "center" });
      doc.font("Helvetica-Bold").fontSize(10).text(principalName, left + 20, signY + 16, { width: 190, align: "center" });
      doc.font("Helvetica").fontSize(9).text("Principal", left + 20, signY + 30, { width: 190, align: "center" });
      doc.font("Helvetica").fontSize(10).text("____________________________", right - 210, signY, { width: 190, align: "center" });
      doc.font("Helvetica-Bold").fontSize(10).text("School Seal", right - 210, signY + 16, { width: 190, align: "center" });
      doc.font("Helvetica").fontSize(8).fillColor("#666666").text("Issued electronically by the School Management System", left, doc.page.height - 72, { width: right - left, align: "center" });
    });

    await writeAuditLog({ action: "certificate_pdf_downloaded", module: "certificates", recordId: id, metadata: { certificateNumber: certificate.certificateNumber, userId: actor.id } });
    const safeNumber = certificate.certificateNumber.replace(/[^a-zA-Z0-9_-]/g, "-");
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
