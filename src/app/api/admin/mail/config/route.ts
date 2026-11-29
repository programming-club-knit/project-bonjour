import { NextResponse, connection } from "next/server";
import { requireAdmin, serverError } from "@/lib/auth/require-admin";
import {
  getMailConfigView,
  mailConfigUpdateSchema,
  saveMailConfig,
} from "@/lib/server/mail-config";
import { getMailerStatus } from "@/lib/server/mailer";
import { noStore, parseBody } from "@/lib/server/query";

// GET /api/admin/mail/config — masked mail service configuration (admin only)
export async function GET() {
  await connection();

  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    const [config, status] = await Promise.all([
      getMailConfigView(),
      getMailerStatus(),
    ]);

    return NextResponse.json({ success: true, config, status }, noStore);
  } catch (error) {
    return serverError("Reading mail configuration failed", error);
  }
}

// PUT /api/admin/mail/config — save Resend / Brevo / Amazon SES credentials & active provider
export async function PUT(request: Request) {
  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    const body = await parseBody(
      request,
      mailConfigUpdateSchema,
      "Please check the mail configuration fields."
    );
    if ("response" in body) return body.response;

    const config = await saveMailConfig(body.data);
    const status = await getMailerStatus();

    return NextResponse.json({
      success: true,
      message: "Mail service configuration saved.",
      config,
      status,
    });
  } catch (error) {
    return serverError("Saving mail configuration failed", error);
  }
}
