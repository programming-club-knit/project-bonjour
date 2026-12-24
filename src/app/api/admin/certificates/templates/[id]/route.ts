import { NextResponse, connection } from "next/server";
import { PDFDocument } from "pdf-lib";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { badRequest, isObjectId, noStore, notFound, parseBody } from "@/lib/server/query";
import {
  MAX_FONT_BYTES,
  MAX_FONT_MB,
  MAX_PDF_BYTES,
  MAX_PDF_MB,
  patchTemplateSchema,
  toTemplateSummary,
} from "@/lib/server/certificates";
import { CertificateTemplate } from "@/models/CertificateTemplate";

type Context = { params: Promise<{ id: string }> };

// GET /api/admin/certificates/templates/:id
export async function GET(_request: Request, { params }: Context) {
  await connection();
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Template not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const doc = await CertificateTemplate.findById(id)
      .select("-pdfData -customFonts.fontData")
      .lean();
    if (!doc) return notFound("Template not found.");

    return NextResponse.json({ success: true, template: toTemplateSummary(doc) }, noStore);
  } catch (error) {
    return serverError("Loading certificate template failed", error);
  }
}

// PATCH /api/admin/certificates/templates/:id
// Supports JSON updates (fields, name, eventId, emailSubject, emailBody, removeFontKey)
// OR multipart/form-data to replace the PDF or attach a custom .ttf/.otf font.
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Template not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const fontFile = form.get("fontFile");

      const doc = await CertificateTemplate.findById(id);
      if (!doc) return notFound("Template not found.");

      if (file instanceof File) {
        const isPdf =
          file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf) return badRequest("Only PDF files are supported.");
        if (file.size === 0 || file.size > MAX_PDF_BYTES) {
          return badRequest(`PDF template must be between 1 B and ${MAX_PDF_MB} MB.`);
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        let pageWidth = doc.pageWidth;
        let pageHeight = doc.pageHeight;
        try {
          const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const pages = pdfDoc.getPages();
          if (pages.length === 0) return badRequest("That PDF has no pages.");
          const size = pages[0].getSize();
          pageWidth = Math.round(size.width * 100) / 100;
          pageHeight = Math.round(size.height * 100) / 100;
        } catch {
          return badRequest("Couldn't read that PDF file.");
        }
        doc.pdfData = Buffer.from(bytes);
        doc.fileName = file.name || doc.fileName;
        doc.fileSize = file.size;
        doc.pageWidth = pageWidth;
        doc.pageHeight = pageHeight;
      }

      if (fontFile instanceof File) {
        const lower = fontFile.name.toLowerCase();
        if (!lower.endsWith(".ttf") && !lower.endsWith(".otf")) {
          return badRequest("Upload a .ttf or .otf font file.");
        }
        if (fontFile.size === 0 || fontFile.size > MAX_FONT_BYTES) {
          return badRequest(`Font file must be under ${MAX_FONT_MB} MB.`);
        }
        if ((doc.customFonts?.length ?? 0) >= 8) {
          return badRequest("Maximum 8 custom fonts per template.");
        }
        const fontBytes = Buffer.from(await fontFile.arrayBuffer());
        const baseName =
          String(form.get("fontName") ?? "").trim() ||
          fontFile.name.replace(/\.(ttf|otf)$/i, "").trim() ||
          "Custom Font";
        const key = `${baseName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "font"}-${Date.now().toString(36)}`;
        doc.customFonts.push({
          key,
          name: baseName.slice(0, 60),
          fileName: fontFile.name,
          fontData: fontBytes,
        });
      }

      doc.updatedBy = auth.user.id as unknown as typeof doc.updatedBy;
      await doc.save();

      const fresh = await CertificateTemplate.findById(id)
        .select("-pdfData -customFonts.fontData")
        .lean();
      return NextResponse.json({
        success: true,
        template: fresh ? toTemplateSummary(fresh) : null,
      });
    }

    const body = await parseBody(request, patchTemplateSchema);
    if ("response" in body) return body.response;

    const { name, eventId, fields, emailSubject, emailBody, removeFontKey } = body.data;
    const update: Record<string, unknown> = { updatedBy: auth.user.id };

    if (name !== undefined) update.name = name;
    if (eventId !== undefined) {
      update.eventId = eventId && isObjectId(eventId) ? eventId : null;
    }
    if (fields !== undefined) update.fields = fields;
    if (emailSubject !== undefined) update.emailSubject = emailSubject;
    if (emailBody !== undefined) update.emailBody = emailBody;

    const queryUpdate: Record<string, unknown> = { $set: update };
    if (removeFontKey) {
      queryUpdate.$pull = { customFonts: { key: removeFontKey } };
    }

    const updated = await CertificateTemplate.findByIdAndUpdate(id, queryUpdate, {
      returnDocument: "after",
      select: "-pdfData -customFonts.fontData",
    }).lean();

    if (!updated) return notFound("Template not found.");
    return NextResponse.json({ success: true, template: toTemplateSummary(updated) });
  } catch (error) {
    return serverError("Updating certificate template failed", error);
  }
}

// DELETE /api/admin/certificates/templates/:id
export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Template not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const deleted = await CertificateTemplate.findByIdAndDelete(id).select("_id").lean();
    if (!deleted) return notFound("Template not found.");

    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("Deleting certificate template failed", error);
  }
}
