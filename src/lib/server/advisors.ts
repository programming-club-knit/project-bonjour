import "server-only";
import { z } from "zod";
import type { Types } from "mongoose";
import type { AdvisorInput, FacultyAdvisor as Advisor } from "@/lib/types/admin";
import { optionalUrl, text } from "@/lib/server/events";
import type { FacultyAdvisorDoc } from "@/models/FacultyAdvisor";

export const advisorInputSchema = z.object({
  name: text(100).min(1, "Name is required."),
  role: text(150).min(1, "Role is required."),
  imageUrl: optionalUrl.default(""),
  profileUrl: optionalUrl.default(""),
  order: z.number().int("Use a whole number.").min(0, "Use 0 or more.").max(9999).default(0),
}) satisfies z.ZodType<AdvisorInput, unknown>;

export function toAdvisor(a: FacultyAdvisorDoc & { _id: Types.ObjectId }): Advisor {
  return {
    id: a._id.toString(),
    name: a.name,
    role: a.role,
    imageUrl: a.imageUrl ?? "",
    profileUrl: a.profileUrl ?? "",
    order: a.order ?? 0,
  };
}
