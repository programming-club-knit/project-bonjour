import { NextResponse, connection, type NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { badRequest, isObjectId, noStore } from "@/lib/server/query";
import {
  MAX_PDF_BYTES,
  MAX_PDF_MB,
  certificateFieldSchema,
  defaultStarterFields,
  toTemplateSummary,
} from "@/lib/server/certificates";
import { CertificateTemplate } from "@/models/CertificateTemplate";
import { z } from "zod";

// GET /api/admin/certificates/templates?eventId=...
// Lists templates (metadata + fields only, omitting heavy binary PDF/font data).
export async function GET(request: NextRequest) {
  await connection();

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const eventId = request.nextUrl.searchParams.get("eventId");
    const filter =
      eventId && isObjectId(eventId)
        ? { $or: [{ eventId }, { eventId: null }] }
        : {};

    await connectDB();
    const docs = await CertificateTemplate.find(filter)
      .select("-pdfData -customFonts.fontData")
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    // Put templates matching the selected event first.
    const templates = docs.map(toTemplateSummary).sort((a, b) => {
      if (eventId) {
        if (a.eventId === eventId && b.eventId !== eventId) return -1;
        if (b.eventId === eventId && a.eventId !== eventId) return 1;
      }
      return 0;
    });

    return NextResponse.json({ success: true, templates }, noStore);
  } catch (error) {
    return serverError("Listing certificate templates failed", error);
  }
}

// POST /api/admin/certificates/templates (multipart/form-data)
// Uploads a PDF certificate template, reads its exact page dimensions, and saves it.
export async function POST(request: Request) {
  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return badRequest("Choose a PDF file to upload.");
    }
    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return badRequest("Only PDF files are supported for certificate templates.");
    }
    if (file.size === 0) {
      return badRequest("The uploaded PDF file is empty.");
    }
    if (file.size > MAX_PDF_BYTES) {
      return badRequest(`PDF template must be under ${MAX_PDF_MB} MB.`);
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdfBytes = new Uint8Array(arrayBuffer);

    let pageWidth = 842;
    let pageHeight = 595;
    try {
      const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
      const pages = pdfDoc.getPages();
      if (pages.length === 0) {
        return badRequest("That PDF has no pages.");
      }
      const size = pages[0].getSize();
      pageWidth = Math.round(size.width * 100) / 100;
      pageHeight = Math.round(size.height * 100) / 100;
    } catch {
      return badRequest("Couldn't read that PDF. Make sure it's a valid, uncorrupted PDF file.");
    }

    const rawName = String(form.get("name") ?? "").trim();
    const name =
      rawName ||
      file.name.replace(/\.pdf$/i, "").trim().slice(0, 120) ||
      "Certificate Template";

    const rawEventId = form.get("eventId");
    const eventId =
      typeof rawEventId === "string" && isObjectId(rawEventId) ? rawEventId : null;

    let fields = defaultStarterFields(pageWidth, pageHeight);
    const rawFields = form.get("fields");
    if (typeof rawFields === "string" && rawFields.trim()) {
      try {
        const parsed = z.array(certificateFieldSchema).max(60).safeParse(JSON.parse(rawFields));
        if (parsed.success) fields = parsed.data;
      } catch {
        // Keep starter fields if custom JSON wasn't valid.
      }
    }

    await connectDB();
    const doc = await CertificateTemplate.create({
      eventId,
      name,
      fileName: file.name || "certificate.pdf",
      fileSize: file.size,
      pageWidth,
      pageHeight,
      pdfData: Buffer.from(pdfBytes),
      fields,
      createdBy: auth.user.id,
      updatedBy: auth.user.id,
    });

    return NextResponse.json(
      { success: true, template: toTemplateSummary(doc.toObject()) },
      { status: 201 }
    );
  } catch (error) {
    return serverError("Uploading certificate template failed", error);
  }
}
