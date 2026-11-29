import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { badRequest, isObjectId, notFound } from "@/lib/server/query";
import { interpolateTemplate } from "@/lib/certificates/types";
import { getMailTemplates } from "@/lib/server/mail-config";
import { getMailerStatus, sendMail } from "@/lib/server/mailer";
import { EmailLog } from "@/models/EmailLog";
import { Event } from "@/models/Event";
import { EventRegistration } from "@/models/EventRegistration";

type Context = { params: Promise<{ id: string }> };

const DATE_FMT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

// POST /api/admin/mail/logs/:id/resend — retry a failed registration/participation email log
export async function POST(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Email log not found.");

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

    await connectDB();
    const log = await EmailLog.findById(id);
    if (!log) return notFound("Email log not found.");

    if (log.emailType === "certificate") {
      return badRequest(
        "Certificate PDFs are generated from Certificate Studio. Re-send it from the Certificates tab."
      );
    }

    const [event, registration, templates] = await Promise.all([
      Event.findById(log.eventId, "title date venue").lean(),
      EventRegistration.findById(log.registrationId, "registrationId type name").lean(),
      getMailTemplates(),
    ]);

    const eventTitle = event?.title || "PTSC Event";
    const eventDate = event?.date ? DATE_FMT.format(new Date(event.date)) : "TBA";
    const venue = event?.venue || "Campus";
    const name = log.recipientName || "Participant";
    const regId = registration?.registrationId || "";
    const teamName =
      registration?.type === "team" && registration.name ? registration.name : "";
    const teamLine = teamName ? `\nTeam: ${teamName}` : "";

    const data = {
      name,
      eventTitle,
      registrationId: regId || "—",
      teamName,
      teamLine,
      eventDate,
      venue,
    };

    const subject = interpolateTemplate(
      log.emailType === "registration"
        ? templates.registrationSubject
        : templates.participationSubject,
      data
    ).trim();

    const body = interpolateTemplate(
      log.emailType === "registration"
        ? templates.registrationBody
        : templates.participationBody,
      data
    ).trim();

    try {
      await sendMail({
        to: log.recipientEmail,
        toName: name,
        subject,
        text: body,
      });

      log.status = "sent";
      log.sentAt = new Date();
      log.errorMessage = undefined;
      log.retryCount = (log.retryCount ?? 0) + 1;
      log.updatedAt = new Date();
      await log.save();

      return NextResponse.json({
        success: true,
        message: `Resent email to ${log.recipientEmail}.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Resend failed.";
      log.status = "failed";
      log.failedAt = new Date();
      log.errorMessage = msg.slice(0, 500);
      log.retryCount = (log.retryCount ?? 0) + 1;
      log.updatedAt = new Date();
      await log.save();

      return NextResponse.json({ success: false, message: msg }, { status: 502 });
    }
  } catch (error) {
    return serverError("Resending email failed", error);
  }
}
