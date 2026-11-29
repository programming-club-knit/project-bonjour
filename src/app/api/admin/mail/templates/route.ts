import { NextResponse, connection } from "next/server";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import {
  getMailTemplates,
  mailTemplatesSchema,
  saveMailTemplates,
} from "@/lib/server/mail-config";
import { noStore, parseBody } from "@/lib/server/query";

// GET /api/admin/mail/templates — read default registration & participation email copy
export async function GET() {
  await connection();

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const templates = await getMailTemplates(true);
    return NextResponse.json({ success: true, templates }, noStore);
  } catch (error) {
    return serverError("Reading email templates failed", error);
  }
}

// PUT /api/admin/mail/templates — update default registration & participation email copy
export async function PUT(request: Request) {
  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    const parsed = await parseBody(
      request,
      mailTemplatesSchema,
      "Please check the email subject and body fields."
    );
    if ("response" in parsed) return parsed.response;

    const templates = await saveMailTemplates(parsed.data);
    return NextResponse.json({
      success: true,
      message: "Email content templates saved.",
      templates,
    });
  } catch (error) {
    return serverError("Saving email templates failed", error);
  }
}
