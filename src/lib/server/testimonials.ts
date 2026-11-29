import "server-only";
import { z } from "zod";
import type { Types } from "mongoose";
import { NextResponse } from "next/server";
import { fieldErrors } from "@/lib/auth/validation";
import type { AdminTestimonial, TestimonialInput } from "@/lib/types/admin";
import type { TestimonialDoc } from "@/models/Testimonial";
import { optionalUrl, text } from "@/lib/server/events";
import { badRequest, parseBody } from "@/lib/server/query";

export const TESTIMONIALS_TAG = "testimonials";

type TestimonialRecord = TestimonialDoc & {
  _id: Types.ObjectId;
  createdAt?: Date;
};

export const testimonialInputSchema = z.object({
  quote: text(3500).min(1, "A testimonial quote is required."),
  name: text(100).min(1, "A name is required."),
  designation: text(150).default(""),
  companyName: text(150).default(""),
  imageUrl: optionalUrl.default(""),
  imageStorage: z.enum(["url", "mongodb"]).default("url"),
  published: z.boolean().default(false),
}) satisfies z.ZodType<TestimonialInput, unknown>;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export async function parseTestimonialRequest(request: Request): Promise<
  | {
      data: z.output<typeof testimonialInputSchema>;
      photo: { data: Buffer; contentType: string } | null;
    }
  | { response: NextResponse }
> {
  if (!request.headers.get("content-type")?.includes("multipart/form-data")) {
    const body = await parseBody(
      request,
      testimonialInputSchema,
      "Please fix the highlighted fields."
    );
    return "response" in body ? body : { ...body, photo: null };
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return { response: badRequest("Invalid testimonial form data.") };
  }

  const parsed = testimonialInputSchema.safeParse({
    quote: formData.get("quote"),
    name: formData.get("name"),
    designation: formData.get("designation"),
    companyName: formData.get("companyName"),
    imageUrl: formData.get("imageUrl"),
    imageStorage: formData.get("imageStorage"),
    published: formData.get("published") === "true",
  });
  if (!parsed.success) {
    return {
      response: badRequest(
        "Please fix the highlighted fields.",
        fieldErrors(parsed.error)
      ),
    };
  }

  const file = formData.get("mongoImage");
  if (file === null || typeof file === "string" || file.size === 0) {
    return { data: parsed.data, photo: null };
  }
  if (!IMAGE_CONTENT_TYPES.has(file.type)) {
    return {
      response: badRequest("Choose a JPG, PNG, WebP or GIF image."),
    };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { response: badRequest("The image must be 5 MB or smaller.") };
  }

  return {
    data: parsed.data,
    photo: {
      data: Buffer.from(await file.arrayBuffer()),
      contentType: file.type,
    },
  };
}

export function inputToTestimonialDoc(input: z.output<typeof testimonialInputSchema>) {
  return {
    quote: input.quote,
    name: input.name,
    designation: input.designation,
    companyName: input.companyName,
    imageUrl: input.imageStorage === "url" ? input.imageUrl || "" : "",
    imageStorage: input.imageStorage,
    published: input.published,
  };
}

export function toAdminTestimonial(
  testimonial: TestimonialRecord
): AdminTestimonial {
  return {
    id: testimonial._id.toString(),
    quote: testimonial.quote,
    name: testimonial.name,
    designation: testimonial.designation ?? "",
    companyName: testimonial.companyName ?? "",
    imageUrl:
      testimonial.imageStorage === "mongodb"
        ? `/api/testimonials/${testimonial._id.toString()}/image`
        : testimonial.imageUrl ?? "",
    imageStorage: testimonial.imageStorage === "mongodb" ? "mongodb" : "url",
    published: Boolean(testimonial.published),
    createdAt: testimonial.createdAt
      ? new Date(testimonial.createdAt).toISOString()
      : null,
  };
}
