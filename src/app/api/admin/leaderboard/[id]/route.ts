import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { isObjectId, notFound, parseBody } from "@/lib/server/query";
import { clearChangedRatings, studentInputSchema, updateRankings } from "@/lib/server/leaderboard";
import { Leaderboard } from "@/models/Leaderboard";
import { Student } from "@/models/Student";

type Context = { params: Promise<{ id: string }> };

// PATCH /api/admin/leaderboard/:id — save a student's details.
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Student not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const body = await parseBody(request, studentInputSchema, "Please fix these fields.");
    if ("response" in body) return body.response;

    await connectDB();
    // Returns the document as it was, to see which usernames changed.
    const before = await Student.findByIdAndUpdate(id, { $set: body.data }, { runValidators: true }).lean();
    if (!before) return notFound("Student not found.");
    await clearChangedRatings(id, before, body.data);
    return NextResponse.json({ success: true, message: "Student saved." });
  } catch (error) {
    return serverError("Saving student failed", error);
  }
}

// DELETE /api/admin/leaderboard/:id — takes a student and their ratings off the board.
export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Student not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const result = await Student.deleteOne({ _id: id });
    if (result.deletedCount === 0) return notFound("Student not found.");
    await Leaderboard.deleteMany({ studentId: id });
    await updateRankings(); // everyone below moves up
    return NextResponse.json({ success: true, message: "Student removed." });
  } catch (error) {
    return serverError("Removing student failed", error);
  }
}
