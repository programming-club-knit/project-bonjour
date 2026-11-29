import { NextResponse, connection } from "next/server";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { getMailerStatus } from "@/lib/server/mailer";
import { noStore } from "@/lib/server/query";

// GET /api/admin/certificates/mail-status
export async function GET() {
  await connection();

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const status = await getMailerStatus();
    return NextResponse.json({ success: true, ...status }, noStore);
  } catch (error) {
    return serverError("Checking mail configuration failed", error);
  }
}
