import "server-only";
import type { ClientSession, Types } from "mongoose";
import { registrationSpotsLeft } from "@/lib/events";
import { Event, type EventDoc } from "@/models/Event";
import { EventRegistration } from "@/models/EventRegistration";

/** First operation in a slot-claim transaction. Every signup and restore writes
 *  the same event document, so a competing transaction retries with a fresh
 *  snapshot instead of counting and taking the same final slot. */
export function lockRegistrationEvent(eventId: Types.ObjectId, session: ClientSession) {
  return Event.findOneAndUpdate(
    { _id: eventId },
    { $inc: { registrationRevision: 1 } },
    { session, returnDocument: "after", timestamps: false }
  ).lean();
}

export async function countRegistrationSpotsLeft(
  event: EventDoc & { _id: Types.ObjectId },
  session: ClientSession
) {
  if (registrationSpotsLeft(event, 0) === undefined) return undefined;
  const registered = await EventRegistration.countDocuments({
    eventId: event._id,
    deleted: { $ne: true },
  }).session(session);
  return registrationSpotsLeft(event, registered);
}
