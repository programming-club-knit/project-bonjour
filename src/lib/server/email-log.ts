import "server-only";
import { isObjectId } from "@/lib/server/query";
import type { EmailType } from "@/lib/types/admin";
import { EmailLog } from "@/models/EmailLog";

interface Delivery {
  eventId: string | null;
  registrationId: string | null | undefined;
  emailType: EmailType;
  email: string;
  name: string;
  /** Why it failed; leave out when it was sent. */
  error?: string;
  /** The message as sent, so a resend repeats it word for word. */
  subject?: string;
  body?: string;
}

/**
 * Records one email in the delivery log. People added by hand or from a CSV have no
 * registration, so they aren't logged. Never throws: by now the email has gone out (or
 * failed), and a logging problem must not change what the sender is told.
 */
export async function logDelivery(d: Delivery) {
  if (!d.eventId || !isObjectId(d.eventId) || !d.registrationId || !isObjectId(d.registrationId)) return;
  const now = new Date();
  try {
    await EmailLog.create({
      eventId: d.eventId,
      registrationId: d.registrationId,
      emailType: d.emailType,
      recipientEmail: d.email || "(none)",
      recipientName: d.name,
      subject: d.subject,
      body: d.body,
      ...(d.error === undefined
        ? { status: "sent", sentAt: now }
        : { status: "failed", failedAt: now, errorMessage: d.error.slice(0, 500) }),
    });
  } catch (error) {
    console.error("Logging an email failed:", error);
  }
}
