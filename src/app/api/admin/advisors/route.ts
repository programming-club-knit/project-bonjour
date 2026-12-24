import { NextResponse, connection } from "next/server";
import { revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin, serverError } from "@/lib/auth/require-admin";
import { noStore, parseBody } from "@/lib/server/query";
import { advisorInputSchema, toAdvisor } from "@/lib/server/advisors";
import { TEAM_TAG } from "@/lib/server/public-team";
import { FacultyAdvisor } from "@/models/FacultyAdvisor";

// GET /api/admin/advisors — every faculty advisor, in display order.
export async function GET() {
  await connection();

  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    await connectDB();
    const advisors = await FacultyAdvisor.find().sort({ order: 1, name: 1 }).lean();
    return NextResponse.json({ success: true, advisors: advisors.map(toAdvisor) }, noStore);
  } catch (error) {
    return serverError("Listing advisors failed", error);
  }
}

// POST /api/admin/advisors — add one.
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    const body = await parseBody(request, advisorInputSchema, "Please fix these fields.");
    if ("response" in body) return body.response;

    await connectDB();
    const advisor = await FacultyAdvisor.create(body.data);
    revalidateTag(TEAM_TAG, { expire: 0 }); // the public Team page lists advisors
    return NextResponse.json(
      { success: true, message: "Advisor added.", advisor: toAdvisor(advisor.toObject()) },
      { status: 201 }
    );
  } catch (error) {
    return serverError("Adding advisor failed", error);
  }
}
