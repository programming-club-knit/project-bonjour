import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { serverError } from "@/lib/auth/require-admin";
import { computeAcademicFromRoll } from "@/lib/academic";
import { externalRegistrationUrl } from "@/lib/events";
import { badRequest, isObjectId, notFound, parseBody } from "@/lib/server/query";
import { rateLimit } from "@/lib/server/rate-limit";
import { EVENTS_TAG, isDuplicateKeyError, registrationOpen } from "@/lib/server/events";
import { countRegistrationSpotsLeft, lockRegistrationEvent } from "@/lib/server/registration-capacity";
import {
  cleanAnswers,
  individualSchema,
  makeRegistrationId,
  teamSchema,
  type Answers,
  type Person,
} from "@/lib/server/registration";
import { interpolateTemplate } from "@/lib/certificates/types";
import { getMailTemplates, getResolvedMailConfig } from "@/lib/server/mail-config";
import { getMailerStatus, sendMail } from "@/lib/server/mailer";
import { EmailLog } from "@/models/EmailLog";
import { Event } from "@/models/Event";
import { EventRegistration } from "@/models/EventRegistration";

type Context = { params: Promise<{ slug: string }> };

function registrationConflict(message: string) {
  return NextResponse.json({ success: false, message }, { status: 409 });
}

type StoredPerson = {
  name: string;
  gender: string;
  rollNo: string;
  year: number;
  branch: string;
  contactNo: string;
  email: string;
  dynamic: Answers;
};

/** The person's built-in answers plus year and branch worked out from the roll number. */
function withAcademic(
  p: Person,
  dynamic: Answers,
  prefix: string
): { error: string } | { person: StoredPerson } {
  const academic = computeAcademicFromRoll(p.rollNo);
  if (!academic.valid) return { error: `${prefix}${academic.reason}.` };
  return {
    person: {
      name: p.name,
      gender: p.gender,
      rollNo: p.rollNo,
      year: academic.year,
      branch: academic.branch,
      contactNo: p.contactNo,
      email: p.email,
      dynamic,
    },
  };
}

// POST /api/events/:slug/register — public sign-up for an event.
//
// Individual events: { name, gender, rollNo, contactNo, email, dynamic? }
// Team events:       { team: { teamName, dynamic? }, participants: [...], leaderIndex? }
//
// `dynamic` holds the answers to the event's custom questions, keyed by field name.
export async function POST(request: Request, { params }: Context) {
  const { slug } = await params;

  try {
    // Campus Wi-Fi shares a few IPs between many students, so this is generous.
    const limited = await rateLimit(request, { name: "register", limit: 60, windowSeconds: 600 });
    if (limited) return limited;

    await connectDB();
    const event = await Event.findOne({
      published: { $ne: false },
      $or: [{ slug }, ...(isObjectId(slug) ? [{ _id: slug }] : [])],
    }).lean();
    if (!event) return notFound("Event not found.");

    if (!registrationOpen(event)) {
      return registrationConflict("Registration for this event is closed.");
    }
    if (externalRegistrationUrl(event)) {
      return badRequest("This event takes registrations through a Google Form.");
    }

    const team = event.registrationType === "team";
    const eventFields = event.useCustomForm ? (event.registrationFields ?? []) : [];
    const memberFields = event.useCustomForm ? (event.participantFields ?? []) : [];

    // ---- Validate, and build the document to store.
    let doc: Record<string, unknown>;
    let rolls: string[];
    let emails: string[];

    if (team) {
      const body = await parseBody(request, teamSchema, "Please fix the highlighted fields.");
      if ("response" in body) return body.response;
      const { team: teamInfo, participants, leaderIndex } = body.data;

      const min = Math.max(1, event.teamMinSize ?? 1);
      const max = Math.max(min, event.teamMaxSize ?? min);
      if (participants.length < min || participants.length > max) {
        return badRequest(`Team size must be between ${min} and ${max}.`);
      }
      if (leaderIndex >= participants.length) return badRequest("Pick a valid team leader.");

      const teamAnswers = cleanAnswers(eventFields, teamInfo.dynamic);
      if ("error" in teamAnswers) return badRequest(teamAnswers.error);

      const people = [];
      for (const [i, p] of participants.entries()) {
        const prefix = `Participant #${i + 1}: `;
        const answers = cleanAnswers(memberFields, p.dynamic, prefix);
        if ("error" in answers) return badRequest(answers.error);
        const built = withAcademic(p, answers.data, prefix);
        if ("error" in built) return badRequest(built.error);
        people.push(built.person);
      }

      rolls = people.map((p) => p.rollNo);
      emails = people.map((p) => p.email.toLowerCase());
      doc = {
        type: "team",
        name: teamInfo.teamName, // the list views read `name` for every registration
        team: { teamName: teamInfo.teamName, dynamic: teamAnswers.data },
        participants: people,
        leaderIndex,
      };
    } else {
      const body = await parseBody(request, individualSchema, "Please fix the highlighted fields.");
      if ("response" in body) return body.response;
      const p = body.data;

      const answers = cleanAnswers(eventFields, p.dynamic);
      if ("error" in answers) return badRequest(answers.error);
      const built = withAcademic(p, answers.data, "");
      if ("error" in built) return badRequest(built.error);

      rolls = [p.rollNo];
      emails = [p.email.toLowerCase()];
      doc = { type: "individual", ...built.person };
    }

    // ---- The same roll number or email can't sign up twice for one event, alone or in
    // a team. (Checked here, not with a unique index: the existing data already
    // has repeats from the old site, which would stop the index being built.)
    if (new Set(rolls).size !== rolls.length) {
      return badRequest("Each team member needs a different roll number.");
    }
    if (new Set(emails).size !== emails.length) {
      return badRequest("Each team member needs a different email address.");
    }
    const taken = await EventRegistration.find(
      {
        eventId: event._id,
        deleted: { $ne: true },
        $or: [
          { rollNo: { $in: rolls } },
          { "participants.rollNo": { $in: rolls } },
          { email: { $in: emails } },
          { "participants.email": { $in: emails } },
        ],
      },
      "rollNo email participants.rollNo participants.email"
    )
      .collation({ locale: "en", strength: 2 })
      .lean();
    const takenRolls = new Set(
      taken.flatMap((r) => [r.rollNo, ...(r.participants ?? []).map((p) => p.rollNo)])
    );
    const repeatRoll = rolls.find((r) => takenRolls.has(r));
    if (repeatRoll) {
      return NextResponse.json(
        {
          success: false,
          message: `Roll number ${repeatRoll} is already registered for this event.`,
        },
        { status: 409 }
      );
    }
    const takenEmails = new Set(
      taken.flatMap((r) => [
        r.email?.toLowerCase(),
        ...(r.participants ?? []).map((p) => p.email?.toLowerCase()),
      ]).filter(Boolean)
    );
    const repeatEmail = emails.find((e) => takenEmails.has(e.toLowerCase()));
    if (repeatEmail) {
      return NextResponse.json(
        {
          success: false,
          message: `Email ${repeatEmail} is already registered for this event.`,
        },
        { status: 409 }
      );
    }

    // A duplicate registration ID aborts the transaction: retry the whole claim.
    const claimSlot = async () => {
      for (let attempt = 0; attempt < 8; attempt++) {
        try {
          return await Event.db.transaction(async (session) => {
            const current = await lockRegistrationEvent(event._id, session);
            if (!current) return { response: notFound("Event not found.") };
            if (!registrationOpen(current)) {
              return { response: registrationConflict("Registration for this event is closed.") };
            }
            if (externalRegistrationUrl(current)) {
              return { response: badRequest("This event takes registrations through a Google Form.") };
            }

            const spotsLeft = await countRegistrationSpotsLeft(current, session);
            if (spotsLeft === 0) return { response: registrationConflict("This event is full.") };

            const registration = await new EventRegistration({
              ...doc,
              eventId: current._id,
              registrationId: makeRegistrationId(current.title),
            }).save({ session });
            return { registration, filledLastSpot: spotsLeft === 1 };
          });
        } catch (error) {
          if (!(isDuplicateKeyError(error) && error.keyPattern?.registrationId)) throw error;
        }
      }
      throw new Error("Could not generate a unique registration ID.");
    };

    const result = await claimSlot();
    if (result.response) return result.response;
    const { registration, filledLastSpot } = result;

    // Refresh counts in the background unless the Register action needs to disappear.
    revalidateTag(EVENTS_TAG, filledLastSpot ? { expire: 0 } : "max");

    // Send confirmation email (best-effort) if a mail provider is configured and enabled.
    try {
      const [mailStatus, mailConfig, templates] = await Promise.all([
        getMailerStatus(),
        getResolvedMailConfig(),
        getMailTemplates(),
      ]);
      if (mailStatus.configured && mailConfig.sendRegistrationEmails) {
        const recipients: { name: string; email: string }[] =
          registration.type === "team"
            ? (registration.participants ?? []).map((p) => ({
                name: p.name,
                email: p.email,
              }))
            : registration.email
              ? [{ name: registration.name || "Participant", email: registration.email }]
              : [];

        const eventDate = event.date
          ? new Intl.DateTimeFormat("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            }).format(new Date(event.date))
          : "TBA";

        await Promise.allSettled(
          recipients.map(async (r) => {
            if (!r.email) return;
            const teamName =
              registration.type === "team" && registration.name ? registration.name : "";
            const teamLine = teamName ? `\nTeam: ${teamName}` : "";
            const data = {
              name: r.name,
              eventTitle: event.title,
              registrationId: registration.registrationId ?? "",
              teamName,
              teamLine,
              eventDate,
              venue: event.venue || "Campus",
            };
            const subject = interpolateTemplate(templates.registrationSubject, data).trim();
            const body = interpolateTemplate(templates.registrationBody, data).trim();
            try {
              await sendMail({
                to: r.email,
                toName: r.name,
                subject: subject || `Registration Confirmed: ${event.title}`,
                text: body,
              });
              await EmailLog.create({
                eventId: event._id,
                registrationId: registration._id,
                emailType: "registration",
                recipientEmail: r.email,
                recipientName: r.name,
                status: "sent",
                sentAt: new Date(),
              });
            } catch (err) {
              const msg = err instanceof Error ? err.message : "Failed to send confirmation.";
              await EmailLog.create({
                eventId: event._id,
                registrationId: registration._id,
                emailType: "registration",
                recipientEmail: r.email,
                recipientName: r.name,
                status: "failed",
                failedAt: new Date(),
                errorMessage: msg.slice(0, 500),
              }).catch(() => null);
            }
          })
        );
      }
    } catch {
      // Never block registration if mail config check fails.
    }

    return NextResponse.json(
      {
        success: true,
        message: "You're registered!",
        registration: {
          registrationId: registration.registrationId,
          type: registration.type,
          name: registration.name,
        },
        whatsappGroupLink: event.whatsappGroupLink ?? null,
      },
      { status: 201 }
    );
  } catch (error) {
    return serverError("Registration failed", error);
  }
}
