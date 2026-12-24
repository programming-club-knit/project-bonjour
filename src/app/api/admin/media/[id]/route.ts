import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { isObjectId, notFound } from "@/lib/server/query";
import { Media } from "@/models/Media";

// DELETE /api/admin/media/:id — takes it out of the library. The uploaded file stays
// on Cloudinary, since an event or post may be using its link.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Media not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const result = await Media.deleteOne({ _id: id });
    if (result.deletedCount === 0) return notFound("Media not found.");
    return NextResponse.json({ success: true, message: "Media deleted." });
  } catch (error) {
    return serverError("Deleting media failed", error);
  }
}
