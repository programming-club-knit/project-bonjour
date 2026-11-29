import { NextResponse, connection } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAdmin, serverError } from "@/lib/auth/require-admin";
import { isObjectId, notFound } from "@/lib/server/query";
import { Testimonial } from "@/models/Testimonial";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  await connection();
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Testimonial image not found.");

  try {
    await connectDB();
    const testimonial = await Testimonial.findById(id)
      .select("published imageData imageContentType");
    if (!testimonial?.imageData || !testimonial.imageContentType) {
      return notFound("Testimonial image not found.");
    }

    if (!testimonial.published) {
      const auth = await requireAdmin();
      if ("response" in auth) return auth.response;
    }

    const imageBytes = new Uint8Array(testimonial.imageData.length);
    imageBytes.set(testimonial.imageData);
    return new NextResponse(imageBytes.buffer, {
      headers: {
        "Content-Type": testimonial.imageContentType,
        "Cache-Control": testimonial.published
          ? "public, max-age=300"
          : "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return serverError("Loading testimonial image failed", error);
  }
}
