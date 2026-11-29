import { NextResponse, connection, type NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { isObjectId, noStore, notFound } from "@/lib/server/query";
import { registrationFilter, toRegistrationRow } from "@/lib/server/registrations";
import {
  createDeterministicCertificateId,
  type CertificateParticipant,
} from "@/lib/certificates/types";
import { EmailLog } from "@/models/EmailLog";
import { Event } from "@/models/Event";
import { EventRegistration } from "@/models/EventRegistration";

const EVENT_DATE_FMT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

// GET /api/admin/certificates/participants?eventId=...
// Returns all active participants (individual + flattened team members) for the
// selected event, along with custom form keys and prior certificate mail status.
export async function GET(request: NextRequest) {
  await connection();
  const eventId = request.nextUrl.searchParams.get("eventId") ?? "";
  if (!isObjectId(eventId)) return notFound("Event not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const [event, regDocs, sentLogs] = await Promise.all([
      Event.findById(
        eventId,
        "title date venue registrationFields participantFields registrationType"
      ).lean(),
      EventRegistration.find(registrationFilter(eventId, {}))
        .sort({ createdAt: 1, _id: 1 })
        .lean(),
      EmailLog.find(
        { eventId, emailType: "certificate", status: "sent" },
        "recipientEmail sentAt createdAt"
      )
        .sort({ sentAt: -1 })
        .lean(),
    ]);

    if (!event) return notFound("Event not found.");

    const mailedByEmail = new Map<string, string | null>();
    for (const log of sentLogs) {
      const emailKey = (log.recipientEmail || "").trim().toLowerCase();
      if (!emailKey || mailedByEmail.has(emailKey)) continue;
      const when = log.sentAt ?? log.createdAt;
      mailedByEmail.set(emailKey, when ? new Date(when).toISOString() : null);
    }

    const labelMap = new Map<string, string>();
    for (const f of event.registrationFields ?? []) {
      if (f.name) labelMap.set(f.name, f.label || f.name);
    }
    for (const f of event.participantFields ?? []) {
      if (f.name) labelMap.set(f.name, f.label || f.name);
    }

    const rows = regDocs.map(toRegistrationRow);
    const participants: CertificateParticipant[] = [];
    const discoveredKeys = new Set<string>(labelMap.keys());

    for (const r of rows) {
      const people =
        r.type === "team" && r.participants.length > 0 ? r.participants : [r.lead];

      people.forEach((p, idx) => {
        const extra = { ...r.details, ...p.details };
        for (const k of Object.keys(extra)) discoveredKeys.add(k);

        const emailLower = p.email.trim().toLowerCase();
        const mailedAt = emailLower ? mailedByEmail.get(emailLower) : undefined;
        const seed = `${r.id}:${idx}:${emailLower || p.rollNo || p.name}`;

        participants.push({
          id: `${r.id}:${idx}`,
          registrationObjectId: r.id,
          registrationId: r.registrationId,
          name: p.name,
          email: p.email,
          rollNo: p.rollNo,
          branch: p.branch,
          year: p.year ? String(p.year) : "",
          contactNo: p.contactNo,
          gender: p.gender,
          teamName: r.teamName ?? "",
          role:
            r.type === "team"
              ? idx === r.leaderIndex
                ? "Team Leader"
                : "Team Member"
              : "Participant",
          attended: r.attended,
          certificateId: createDeterministicCertificateId(eventId, seed),
          alreadyMailed: mailedAt !== undefined,
          mailedAt: mailedAt ?? null,
          source: "event",
          extra,
        });
      });
    }

    const customFieldKeys = [...discoveredKeys].map((key) => ({
      key,
      label: labelMap.get(key) ?? key,
    }));

    return NextResponse.json(
      {
        success: true,
        eventMeta: {
          id: eventId,
          title: event.title,
          date: event.date ? EVENT_DATE_FMT.format(new Date(event.date)) : "",
          venue: event.venue ?? "",
        },
        participants,
        customFieldKeys,
      },
      noStore
    );
  } catch (error) {
    return serverError("Loading certificate participants failed", error);
  }
}
