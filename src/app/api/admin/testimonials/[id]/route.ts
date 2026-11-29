import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin, serverError } from "@/lib/auth/require-admin";
import { badRequest, isObjectId, notFound } from "@/lib/server/query";
import {
  inputToTestimonialDoc,
  parseTestimonialRequest,
  TESTIMONIALS_TAG,
  toAdminTestimonial,
} from "@/lib/server/testimonials";
import { Testimonial } from "@/models/Testimonial";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Testimonial not found.");

  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    const body = await parseTestimonialRequest(request);
    if ("response" in body) return body.response;
    if (body.photo && body.data.imageStorage !== "mongodb") {
      return badRequest("Select MongoDB storage for the uploaded photo.");
    }

    await connectDB();
    if (body.data.imageStorage === "mongodb" && !body.photo) {
      const current = await Testimonial.findById(id).select("imageData").lean();
      if (!current) return notFound("Testimonial not found.");
      if (!current.imageData) {
        return badRequest("Choose a photo to store in MongoDB.");
      }
    }

    const update = {
      $set: {
        ...inputToTestimonialDoc(body.data),
        updatedBy: auth.user.id,
        ...(body.photo
          ? {
              imageData: body.photo.data,
              imageContentType: body.photo.contentType,
            }
          : {}),
      },
      ...(body.data.imageStorage === "url"
        ? { $unset: { imageData: "", imageContentType: "" } }
        : {}),
    };
    const testimonial = await Testimonial.findByIdAndUpdate(
      id,
      update,
      { returnDocument: "after", runValidators: true }
    )
      .select("-imageData")
      .lean();
    if (!testimonial) return notFound("Testimonial not found.");

    revalidateTag(TESTIMONIALS_TAG, { expire: 0 });
    return NextResponse.json({
      success: true,
      message: "Testimonial saved.",
      testimonial: toAdminTestimonial(testimonial),
    });
  } catch (error) {
    return serverError("Saving testimonial failed", error);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Testimonial not found.");

  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    await connectDB();
    const result = await Testimonial.deleteOne({ _id: id });
    if (result.deletedCount === 0) return notFound("Testimonial not found.");

    revalidateTag(TESTIMONIALS_TAG, { expire: 0 });
    return NextResponse.json({ success: true, message: "Testimonial deleted." });
  } catch (error) {
    return serverError("Deleting testimonial failed", error);
  }
}
