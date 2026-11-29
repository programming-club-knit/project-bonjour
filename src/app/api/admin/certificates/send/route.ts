import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { badRequest, isObjectId, notFound, parseBody } from "@/lib/server/query";
import { toUint8Array } from "@/lib/server/certificates";
import { renderCertificatePdf, type FontBytesMap } from "@/lib/certificates/render";
import { interpolateTemplate, sanitizeFilename } from "@/lib/certificates/types";
import {
  getMailerStatus,
  sendCertificateEmail,
} from "@/lib/server/mailer";
import { CertificateTemplate } from "@/models/CertificateTemplate";
import { EmailLog } from "@/models/EmailLog";

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47] as const;

function decodePngBase64(b64: string): Uint8Array {
  const bytes = Uint8Array.from(Buffer.from(b64, "base64"));
  if (
    bytes.byteLength < 8 ||
    bytes[0] !== PNG_MAGIC[0] ||
    bytes[1] !== PNG_MAGIC[1] ||
    bytes[2] !== PNG_MAGIC[2] ||
    bytes[3] !== PNG_MAGIC[3]
  ) {
    throw new Error("Invalid PNG certificate payload.");
  }
  return bytes;
}

const recipientSchema = z.object({
  id: z.string().min(1).max(120),
  registrationObjectId: z.string().nullable().optional(),
  name: z.string().min(1).max(180),
  email: z.string().email("Invalid recipient email."),
  data: z.record(z.string(), z.string()),
  attachmentBase64: z.string().max(8_000_000).optional(),
});

const sendSchema = z.object({
  templateId: z.string().min(1),
  eventId: z.string().nullable().optional(),
  subject: z.string().trim().min(1, "Email subject is required.").max(240),
  body: z.string().trim().min(1, "Email body is required.").max(10000),
  attachmentFormat: z.enum(["pdf", "png"]).default("pdf"),
  isTest: z.boolean().optional(),
  recipients: z.array(recipientSchema).min(1).max(15),
});

// POST /api/admin/certificates/send
// Renders personalized PDFs on the server from the saved template, mails each
// recipient via SMTP, and records delivery status in EmailLog.
export async function POST(request: Request) {
  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const status = await getMailerStatus();
    if (!status.configured) {
      return NextResponse.json(
        {
          success: false,
          message:
            "No email provider is configured yet. Open Configuration in the admin panel to set up Resend, Brevo, or Amazon SES.",
        },
        { status: 503 }
      );
    }

    const parsed = await parseBody(request, sendSchema, "Please check the email recipients and message.");
    if ("response" in parsed) return parsed.response;

    const { templateId, eventId, subject, body, attachmentFormat, isTest, recipients } =
      parsed.data;
    if (!isObjectId(templateId)) return notFound("Certificate template not found.");

    await connectDB();
    const template = await CertificateTemplate.findById(templateId).lean();
    if (!template || !template.pdfData) {
      return notFound("Certificate template not found.");
    }

    const pdfBytes = toUint8Array(template.pdfData);
    if (pdfBytes.byteLength === 0) {
      return notFound("Certificate template PDF data is empty.");
    }
    const customFonts: FontBytesMap = {};
    for (const f of template.customFonts ?? []) {
      if (f.key && f.fontData) {
        const fontBytes = toUint8Array(f.fontData);
        if (fontBytes.byteLength > 0) customFonts[f.key] = fontBytes;
      }
    }

    const fields = (template.fields ?? []).map((f) => ({
      id: f.id,
      label: f.label,
      template: f.template,
      x: f.x,
      y: f.y,
      width: f.width,
      fontSize: f.fontSize,
      fontFamily: f.fontFamily ?? "Helvetica-Bold",
      color: f.color ?? "#111827",
      align: (f.align ?? "center") as "left" | "center" | "right",
      transform: (f.transform ?? "none") as "none" | "uppercase" | "lowercase" | "titlecase",
      autoFit: Boolean(f.autoFit),
      opacity: f.opacity ?? 1,
      locked: Boolean(f.locked),
      hidden: Boolean(f.hidden),
    }));

    if (fields.filter((f) => !f.hidden).length === 0) {
      return badRequest("Place at least one visible field on the certificate before sending.");
    }

    const validEventId = eventId && isObjectId(eventId) ? eventId : null;
    const results: {
      id: string;
      email: string;
      name: string;
      status: "sent" | "failed";
      error?: string;
    }[] = [];

    for (const recipient of recipients) {
      const renderedSubject =
        interpolateTemplate(subject, recipient.data).trim() || "Your Certificate";
      const renderedBody = interpolateTemplate(body, recipient.data).trim();
      const baseFilename = sanitizeFilename(recipient.name, "participant");
      const filename =
        attachmentFormat === "png"
          ? `${baseFilename}-certificate.png`
          : `${baseFilename}-certificate.pdf`;

      try {
        const attachmentBytes =
          attachmentFormat === "png"
            ? decodePngBase64(recipient.attachmentBase64 || "")
            : await renderCertificatePdf(
                pdfBytes,
                fields,
                recipient.data,
                customFonts
              );

        await sendCertificateEmail({
          to: recipient.email,
          toName: recipient.name,
          subject: isTest ? `[TEST] ${renderedSubject}` : renderedSubject,
          text: renderedBody,
          attachmentFilename: filename,
          attachmentBytes,
          attachmentContentType:
            attachmentFormat === "png" ? "image/png" : "application/pdf",
        });

        if (
          !isTest &&
          validEventId &&
          recipient.registrationObjectId &&
          isObjectId(recipient.registrationObjectId)
        ) {
          await EmailLog.create({
            eventId: validEventId,
            registrationId: recipient.registrationObjectId,
            emailType: "certificate",
            recipientEmail: recipient.email,
            recipientName: recipient.name,
            status: "sent",
            sentAt: new Date(),
          });
        }

        results.push({
          id: recipient.id,
          email: recipient.email,
          name: recipient.name,
          status: "sent",
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to send email.";
        if (
          !isTest &&
          validEventId &&
          recipient.registrationObjectId &&
          isObjectId(recipient.registrationObjectId)
        ) {
          await EmailLog.create({
            eventId: validEventId,
            registrationId: recipient.registrationObjectId,
            emailType: "certificate",
            recipientEmail: recipient.email,
            recipientName: recipient.name,
            status: "failed",
            failedAt: new Date(),
            errorMessage: message.slice(0, 500),
          }).catch(() => null);
        }

        results.push({
          id: recipient.id,
          email: recipient.email,
          name: recipient.name,
          status: "failed",
          error: message,
        });
      }
    }

    const sentCount = results.filter((r) => r.status === "sent").length;
    const failedCount = results.length - sentCount;

    return NextResponse.json({
      success: true,
      sentCount,
      failedCount,
      results,
    });
  } catch (error) {
    return serverError("Sending certificate emails failed", error);
  }
}
