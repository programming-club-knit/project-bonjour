import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { interpolateTemplate } from "@/lib/certificates/types";
import { getMailerStatus, sendMail } from "@/lib/server/mailer";
import { isObjectId, notFound, parseBody } from "@/lib/server/query";
import { EmailLog } from "@/models/EmailLog";

const recipientSchema = z.object({
  id: z.string().min(1).max(120),
  registrationObjectId: z.string().nullable().optional(),
  name: z.string().min(1).max(180),
  email: z.string().email("Invalid recipient email."),
  data: z.record(z.string(), z.string()),
});

const sendEventMailSchema = z.object({
  eventId: z.string().min(1),
  emailType: z.enum(["participation", "result_selected_members"]).default("participation"),
  subject: z.string().trim().min(1, "Subject is required.").max(240),
  body: z.string().trim().min(1, "Message body is required.").max(10000),
  recipients: z.array(recipientSchema).min(1).max(15),
});

// POST /api/admin/mail/send — send event participation/result emails in batches and log to EmailLog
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
            "No email provider is configured yet. Open Configuration in the admin panel to configure Resend, Brevo, or Amazon SES.",
        },
        { status: 503 }
      );
    }

    const parsed = await parseBody(request, sendEventMailSchema, "Please check recipients and message.");
    if ("response" in parsed) return parsed.response;

    const { eventId, emailType, subject, body, recipients } = parsed.data;
    if (!isObjectId(eventId)) return notFound("Event not found.");

    await connectDB();

    const results: {
      id: string;
      email: string;
      name: string;
      status: "sent" | "failed";
      error?: string;
    }[] = [];

    for (const recipient of recipients) {
      const renderedSubject = interpolateTemplate(subject, recipient.data).trim();
      const renderedBody = interpolateTemplate(body, recipient.data).trim();

      try {
        await sendMail({
          to: recipient.email,
          toName: recipient.name,
          subject: renderedSubject,
          text: renderedBody,
        });

        if (recipient.registrationObjectId && isObjectId(recipient.registrationObjectId)) {
          await EmailLog.create({
            eventId,
            registrationId: recipient.registrationObjectId,
            emailType,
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
        if (recipient.registrationObjectId && isObjectId(recipient.registrationObjectId)) {
          await EmailLog.create({
            eventId,
            registrationId: recipient.registrationObjectId,
            emailType,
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
    return NextResponse.json({
      success: true,
      sentCount,
      failedCount: results.length - sentCount,
      results,
    });
  } catch (error) {
    return serverError("Sending event emails failed", error);
  }
}
