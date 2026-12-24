import { NextResponse, connection } from "next/server";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { noStore, parseBody } from "@/lib/server/query";
import { getLeaderboard, studentInputSchema, updateRankings } from "@/lib/server/leaderboard";
import { Student } from "@/models/Student";

// GET /api/admin/leaderboard — everyone on the leaderboard, and each platform's state.
export async function GET() {
  await connection();

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    return NextResponse.json({ success: true, ...(await getLeaderboard()) }, noStore);
  } catch (error) {
    return serverError("Loading leaderboard failed", error);
  }
}

// POST /api/admin/leaderboard — add a student. Their ratings arrive with the next refresh.
export async function POST(request: Request) {
  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const body = await parseBody(request, studentInputSchema, "Please fix these fields.");
    if ("response" in body) return body.response;

    await connectDB();
    await Student.create(body.data);
    return NextResponse.json({ success: true, message: "Student added." }, { status: 201 });
  } catch (error) {
    return serverError("Adding student failed", error);
  }
}

// PUT /api/admin/leaderboard — recalculate scores and ranks from the stored ratings.
export async function PUT() {
  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const ranked = await updateRankings();
    return NextResponse.json({ success: true, ranked });
  } catch (error) {
    return serverError("Updating rankings failed", error);
  }
}
