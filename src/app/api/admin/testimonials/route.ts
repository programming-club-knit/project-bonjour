import { NextResponse, connection } from "next/server";
import { revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin, requireRole, serverError } from "@/lib/auth/require-admin";
import { badRequest, noStore } from "@/lib/server/query";
import {
  inputToTestimonialDoc,
  parseTestimonialRequest,
  TESTIMONIALS_TAG,
  toAdminTestimonial,
} from "@/lib/server/testimonials";
import { Testimonial } from "@/models/Testimonial";

export async function GET() {
  await connection();

  try {
    const auth = await requireRole(["admin", "member", "normal"]);
    if ("response" in auth) return auth.response;

    await connectDB();
    const filter = auth.user.role === "admin" ? {} : { published: true };
    const rows = await Testimonial.find(filter)
      .select("-imageData")
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    return NextResponse.json(
      { success: true, testimonials: rows.map(toAdminTestimonial) },
      noStore
    );
  } catch (error) {
    return serverError("Listing testimonials failed", error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    const body = await parseTestimonialRequest(request);
    if ("response" in body) return body.response;
    if (body.data.imageStorage === "mongodb" && !body.photo) {
      return badRequest("Choose a photo to store in MongoDB.");
    }
    if (body.photo && body.data.imageStorage !== "mongodb") {
      return badRequest("Select MongoDB storage for the uploaded photo.");
    }

    await connectDB();
    const testimonial = await Testimonial.create({
      ...inputToTestimonialDoc(body.data),
      ...(body.photo
        ? {
            imageData: body.photo.data,
            imageContentType: body.photo.contentType,
          }
        : {}),
      createdBy: auth.user.id,
      updatedBy: auth.user.id,
    });

    revalidateTag(TESTIMONIALS_TAG, { expire: 0 });
    return NextResponse.json(
      {
        success: true,
        message: "Testimonial added.",
        testimonial: toAdminTestimonial(testimonial.toObject()),
      },
      { status: 201 }
    );
  } catch (error) {
    return serverError("Adding testimonial failed", error);
  }
}
