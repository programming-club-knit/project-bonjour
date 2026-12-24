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

// POST /api/admin/mail/logs/:id/resend — send a logged email again. Repeats the stored
// message; older logs have none, so those are written again from the current template.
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

    const stored = log.subject && log.body ? { subject: log.subject, body: log.body } : null;
    // There's no template for results, and sending the participation one would be wrong.
    if (!stored && log.emailType === "result_selected_members") {
      return badRequest(
        "This older results email wasn't saved, so it can't be repeated. Write it again from Send Event Mail."
      );
    }

    const [event, registration, templates] = await Promise.all([
      Event.findById(log.eventId, "title date venue").lean(),
      EventRegistration.findById(log.registrationId, "registrationId type name team.teamName").lean(),
      getMailTemplates(),
    ]);

    const eventTitle = event?.title || "PTSC Event";
    const eventDate = event?.date ? DATE_FMT.format(new Date(event.date)) : "TBA";
    const venue = event?.venue || "Campus";
    const name = log.recipientName || "Participant";
    const regId = registration?.registrationId || "";
    const teamName =
      registration?.type === "team" ? registration.team?.teamName || registration.name || "" : "";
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

    const isRegistration = log.emailType === "registration";
    const subject =
      stored?.subject ??
      interpolateTemplate(
        isRegistration ? templates.registrationSubject : templates.participationSubject,
        data
      ).trim();
    const body =
      stored?.body ??
      interpolateTemplate(
        isRegistration ? templates.registrationBody : templates.participationBody,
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
