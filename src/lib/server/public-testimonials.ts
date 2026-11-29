import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "@/lib/db";
import type { AdminTestimonial } from "@/lib/types/admin";
import { Testimonial } from "@/models/Testimonial";
import { TESTIMONIALS_TAG, toAdminTestimonial } from "@/lib/server/testimonials";

export async function getPublicTestimonials(): Promise<AdminTestimonial[]> {
  "use cache";
  cacheTag(TESTIMONIALS_TAG);
  cacheLife("hours");

  await connectDB();
  const rows = await Testimonial.find({ published: true })
    .select("-imageData")
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  return rows.map(toAdminTestimonial);
}

export async function getPublicTestimonialsSafe(): Promise<AdminTestimonial[]> {
  try {
    return await getPublicTestimonials();
  } catch (error) {
    console.error("Loading testimonials failed:", error);
    return [];
  }
}
