import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireAdmin, serverError } from "@/lib/auth/require-admin";
import { badRequest, isObjectId, notFound, readJson } from "@/lib/server/query";
import { EVENTS_TAG } from "@/lib/server/events";
import { countRegistrationSpotsLeft, lockRegistrationEvent } from "@/lib/server/registration-capacity";
import { EventRegistration } from "@/models/EventRegistration";

type Context = { params: Promise<{ id: string }> };

// Admins only, as on the old site: members can view registrations but not
// trash or restore them.

// DELETE: move to trash (soft delete; nothing is removed).
export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Registration not found.");

  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    await connectDB();
    const result = await EventRegistration.updateOne(
      { _id: id, deleted: { $ne: true } },
      { $set: { deleted: true, deletedAt: new Date() } }
    );
    if (result.matchedCount === 0) return notFound("Registration not found.");
    revalidateTag(EVENTS_TAG, { expire: 0 });
    return NextResponse.json({ success: true, message: "Moved to trash." });
  } catch (error) {
    return serverError("Deleting registration failed", error);
  }
}

const patchSchema = z.object({ action: z.literal("restore") });

// PATCH { action: "restore" }: bring back from the trash.
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Registration not found.");

  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    if (!patchSchema.safeParse(await readJson(request)).success) {
      return badRequest('Expected { "action": "restore" }.');
    }

    await connectDB();
    const row = await EventRegistration.findOne({ _id: id, deleted: true }, "eventId").lean();
    if (!row) return notFound("Registration not in trash.");

    const outcome = await EventRegistration.db.transaction(async (session) => {
      const event = await lockRegistrationEvent(row.eventId, session);
      if (!event) return "missing-event";

      const filter = { _id: id, deleted: true };
      if (!(await EventRegistration.exists(filter).session(session))) return "missing-registration";
      if ((await countRegistrationSpotsLeft(event, session)) === 0) return "full";

      await EventRegistration.updateOne(filter, { $set: { deleted: false, deletedAt: null } }, { session });
      return "restored";
    });
    if (outcome === "missing-event") return notFound("Event not found.");
    if (outcome === "missing-registration") return notFound("Registration not in trash.");
    if (outcome === "full") {
      return NextResponse.json(
        { success: false, message: "This event is full. Free a spot or increase capacity before restoring." },
        { status: 409 }
      );
    }

    revalidateTag(EVENTS_TAG, { expire: 0 });
    return NextResponse.json({ success: true, message: "Restored." });
  } catch (error) {
    return serverError("Restoring registration failed", error);
  }
}
