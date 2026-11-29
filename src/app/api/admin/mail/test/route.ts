import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/require-admin";
import { MAIL_PROVIDERS, MAIL_PROVIDER_LABELS } from "@/lib/mail/types";
import { sendMail } from "@/lib/server/mailer";
import { parseBody } from "@/lib/server/query";

const testSchema = z.object({
  to: z.string().trim().email("Enter a valid recipient email."),
  provider: z.enum(MAIL_PROVIDERS).optional(),
});

// POST /api/admin/mail/test — send a test email through the selected (or active) provider
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if ("response" in auth) return auth.response;

    const body = await parseBody(request, testSchema, "Enter a valid email address.");
    if ("response" in body) return body.response;

    const { to, provider } = body.data;
    const label = provider ? MAIL_PROVIDER_LABELS[provider] : "the active provider";

    const result = await sendMail(
      {
        to,
        subject: `PTSC Mail Test (${provider ? MAIL_PROVIDER_LABELS[provider] : "Active Provider"})`,
        text: `Hi there,\n\nThis is a test email from the PTSC Admin Panel verifying delivery via ${label}.\n\nSent at: ${new Date().toISOString()}`,
      },
      provider ? { provider } : undefined
    );

    return NextResponse.json({
      success: true,
      message: `Test email sent via ${
        result.provider === "smtp"
          ? "Environment SMTP"
          : MAIL_PROVIDER_LABELS[result.provider]
      } (ID: ${result.messageId}).`,
      result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Test email failed.";
    return NextResponse.json({ success: false, message }, { status: 400 });
  }
}
