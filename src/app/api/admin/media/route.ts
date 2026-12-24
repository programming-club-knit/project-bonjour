import { NextResponse, connection, type NextRequest } from "next/server";
import { z } from "zod";
import type { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole, requireStaff, serverError } from "@/lib/auth/require-admin";
import { noStore, pageSizeFrom, pagedRows, parseBody } from "@/lib/server/query";
import { optionalUrl, text } from "@/lib/server/events";
import type { MediaInput, MediaItem } from "@/lib/types/admin";
import { Media, type MediaDoc } from "@/models/Media";

const mediaInputSchema = z.object({
  title: text(120).min(1, "Title is required."),
  description: text(500).default(""),
  imageUrl: optionalUrl.pipe(z.string("Choose an image.").min(1, "Choose an image.")),
}) satisfies z.ZodType<MediaInput, unknown>;

const toMediaItem = (m: MediaDoc & { _id: Types.ObjectId }): MediaItem => ({
  id: m._id.toString(),
  title: m.title,
  description: m.description ?? "",
  imageUrl: m.imageUrl,
  createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : null,
});

// GET /api/admin/media?page=1 — one page of the library, newest first. Everyone
// signed in can look; only staff can add or delete.
export async function GET(request: NextRequest) {
  await connection();

  try {
    const auth = await requireRole(["admin", "member", "normal"]);
    if ("response" in auth) return auth.response;

    const params = request.nextUrl.searchParams;
    await connectDB();
    const { paging, rows } = await pagedRows(
      params,
      pageSizeFrom(params, 12),
      Media.countDocuments(),
      (skip, limit) => Media.find().sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean()
    );
    return NextResponse.json(
      {
        success: true,
        media: rows.map(toMediaItem),
        page: paging.page,
        pageSize: paging.pageSize,
        total: paging.total,
        totalPages: paging.totalPages,
      },
      noStore
    );
  } catch (error) {
    return serverError("Listing media failed", error);
  }
}

// POST /api/admin/media — record an image the browser has just uploaded.
export async function POST(request: Request) {
  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const body = await parseBody(request, mediaInputSchema, "Please fix these fields.");
    if ("response" in body) return body.response;

    await connectDB();
    const media = await Media.create({ ...body.data, uploadedBy: auth.user.id });
    return NextResponse.json(
      { success: true, message: "Media added.", media: toMediaItem(media.toObject()) },
      { status: 201 }
    );
  } catch (error) {
    return serverError("Adding media failed", error);
  }
}
