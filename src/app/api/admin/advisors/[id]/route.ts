import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin, serverError } from "@/lib/auth/require-admin";
import { isObjectId, notFound, parseBody } from "@/lib/server/query";
import { advisorInputSchema, toAdvisor } from "@/lib/server/advisors";
import { TEAM_TAG } from "@/lib/server/public-team";
import { FacultyAdvisor } from "@/models/FacultyAdvisor";

type Context = { params: Promise<{ id: string }> };

// PATCH /api/admin/advisors/:id — save the edit form (same body as create).
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Advisor not found.");

  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    const body = await parseBody(request, advisorInputSchema, "Please fix these fields.");
    if ("response" in body) return body.response;

    await connectDB();
    const advisor = await FacultyAdvisor.findByIdAndUpdate(
      id,
      { $set: body.data },
      { returnDocument: "after", runValidators: true }
    ).lean();
    if (!advisor) return notFound("Advisor not found.");

    revalidateTag(TEAM_TAG, { expire: 0 });
    return NextResponse.json({ success: true, message: "Advisor saved.", advisor: toAdvisor(advisor) });
  } catch (error) {
    return serverError("Saving advisor failed", error);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Advisor not found.");

  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    await connectDB();
    const result = await FacultyAdvisor.deleteOne({ _id: id });
    if (result.deletedCount === 0) return notFound("Advisor not found.");

    revalidateTag(TEAM_TAG, { expire: 0 });
    return NextResponse.json({ success: true, message: "Advisor deleted." });
  } catch (error) {
    return serverError("Deleting advisor failed", error);
  }
}
