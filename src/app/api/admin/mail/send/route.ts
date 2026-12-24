import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { interpolateTemplate } from "@/lib/certificates/types";
import { isEmailAddress } from "@/lib/mail/types";
import { logDelivery } from "@/lib/server/email-log";
import { getMailerStatus, sendMail } from "@/lib/server/mailer";
import { isObjectId, notFound, parseBody } from "@/lib/server/query";

const recipientSchema = z.object({
  id: z.string().min(1).max(120),
  registrationObjectId: z.string().nullable().optional(),
  // Lenient on purpose: one bad row fails on its own below instead of stopping the batch.
  name: z.string().trim().max(180).transform((v) => v || "Participant"),
  email: z.string().trim().max(320),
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

      const log = {
        eventId,
        registrationId: recipient.registrationObjectId,
        emailType,
        email: recipient.email,
        name: recipient.name,
        subject: renderedSubject,
        body: renderedBody,
      };

      try {
        if (!isEmailAddress(recipient.email)) throw new Error("This isn't a valid email address.");
        await sendMail({
          to: recipient.email,
          toName: recipient.name,
          subject: renderedSubject,
          text: renderedBody,
        });

        await logDelivery(log);

        results.push({
          id: recipient.id,
          email: recipient.email,
          name: recipient.name,
          status: "sent",
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to send email.";
        await logDelivery({ ...log, error: message });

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
