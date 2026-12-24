import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { rateLimit } from "@/lib/server/rate-limit";
import { refreshRatings } from "@/lib/server/leaderboard";

// Waits on three other websites, so it can take longer than a normal request.
export const maxDuration = 60;

// POST /api/admin/leaderboard/refresh — fetch everyone's ratings, then re-rank.
export async function POST(request: Request) {
  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    // Shared by everyone: the platforms see one server, whoever pressed the button.
    const limited = await rateLimit(request, {
      name: "leaderboard-refresh",
      limit: 6,
      windowSeconds: 10 * 60,
      by: "all",
    });
    if (limited) return limited;

    await connectDB();
    return NextResponse.json({ success: true, ...(await refreshRatings()) });
  } catch (error) {
    return serverError("Refreshing leaderboard failed", error);
  }
}
