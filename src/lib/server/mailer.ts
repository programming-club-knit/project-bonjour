import "server-only";
import { createHash, createHmac } from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import {
  MAIL_PROVIDER_LABELS,
  type MailerStatusView,
  type MailProvider,
} from "@/lib/mail/types";
import {
  getResolvedMailConfig,
  hasEnvSmtpFallback,
  isProviderConfigured,
  type ResolvedMailConfig,
} from "@/lib/server/mail-config";

export interface MailAttachment {
  filename: string;
  content: Uint8Array | Buffer;
  contentType?: string;
}

export interface SendMailInput {
  to: string | string[];
  toName?: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: MailAttachment[];
}

export interface SendMailResult {
  messageId: string;
  provider: MailProvider | "smtp";
}

function formatFromAddress(fromName: string, fromEmail: string): string {
  const cleanName = fromName.replace(/["<>]/g, "").trim();
  return cleanName ? `${cleanName} <${fromEmail}>` : fromEmail;
}

function readEnvSmtp() {
  const host = process.env.SMTP_HOST?.trim() || "";
  const port = Number(process.env.SMTP_PORT?.trim() || "587") || 587;
  const user = process.env.SMTP_USER?.trim() || "";
  const pass = process.env.SMTP_PASS?.trim() || "";
  const from = process.env.SMTP_FROM?.trim() || user;
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure = secureEnv ? secureEnv === "true" : port === 465;
  return { host, port, user, pass, from, secure };
}

export async function getMailerStatus(): Promise<MailerStatusView> {
  const config = await getResolvedMailConfig();
  if (config.activeProvider && isProviderConfigured(config, config.activeProvider)) {
    const provider = config.activeProvider;
    const fromEmail =
      provider === "resend"
        ? config.resend.fromEmail || config.fromEmail
        : provider === "brevo"
          ? config.brevo.fromEmail || config.fromEmail
          : config.ses.fromEmail || config.fromEmail;

    return {
      configured: true,
      provider,
      providerLabel: MAIL_PROVIDER_LABELS[provider],
      from: formatFromAddress(config.fromName, fromEmail),
      source: "admin",
    };
  }

  if (hasEnvSmtpFallback()) {
    const env = readEnvSmtp();
    return {
      configured: true,
      provider: "smtp",
      providerLabel: "Environment SMTP",
      from: env.from,
      source: "env",
    };
  }

  return {
    configured: false,
    provider: config.activeProvider,
    providerLabel: config.activeProvider ? MAIL_PROVIDER_LABELS[config.activeProvider] : null,
    from: null,
    source: null,
  };
}

let cachedSmtpTransporter: Transporter | null = null;
let cachedSmtpSig = "";

function getSmtpTransporter(opts: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}) {
  const sig = `${opts.host}:${opts.port}:${opts.secure}:${opts.user}:${opts.pass}`;
  if (!cachedSmtpTransporter || cachedSmtpSig !== sig) {
    cachedSmtpTransporter = nodemailer.createTransport({
      host: opts.host,
      port: opts.port,
      secure: opts.secure,
      auth: { user: opts.user, pass: opts.pass },
    });
    cachedSmtpSig = sig;
  }
  return cachedSmtpTransporter;
}

async function sendViaResend(
  config: ResolvedMailConfig,
  input: SendMailInput
): Promise<SendMailResult> {
  const fromEmail = config.resend.fromEmail || config.fromEmail;
  if (!config.resend.apiKey || !fromEmail) {
    throw new Error("Resend API key and From Email are required.");
  }

  const recipients = Array.isArray(input.to) ? input.to : [input.to];
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.resend.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: formatFromAddress(config.fromName, fromEmail),
      to: recipients,
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
      ...(input.replyTo || config.replyTo
        ? { reply_to: input.replyTo || config.replyTo }
        : {}),
      ...(input.attachments?.length
        ? {
            attachments: input.attachments.map((a) => ({
              filename: a.filename,
              content: Buffer.from(a.content).toString("base64"),
            })),
          }
        : {}),
    }),
  });

  const data = (await res.json().catch(() => null)) as
    | { id?: string; message?: string; name?: string }
    | null;
  if (!res.ok) {
    throw new Error(data?.message || `Resend error (${res.status})`);
  }

  return { messageId: data?.id || "resend-ok", provider: "resend" };
}

async function sendViaBrevo(
  config: ResolvedMailConfig,
  input: SendMailInput
): Promise<SendMailResult> {
  const fromEmail = config.brevo.fromEmail || config.fromEmail;
  if (!config.brevo.apiKey || !fromEmail) {
    throw new Error("Brevo API key and From Email are required.");
  }

  const recipients = Array.isArray(input.to) ? input.to : [input.to];
  const replyToEmail = input.replyTo || config.replyTo;

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": config.brevo.apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: {
        name: config.fromName || "PTSC",
        email: fromEmail,
      },
      to: recipients.map((email) => ({
        email,
        ...(input.toName && recipients.length === 1 ? { name: input.toName } : {}),
      })),
      subject: input.subject,
      textContent: input.text,
      ...(input.html ? { htmlContent: input.html } : {}),
      ...(replyToEmail ? { replyTo: { email: replyToEmail } } : {}),
      ...(input.attachments?.length
        ? {
            attachment: input.attachments.map((a) => ({
              name: a.filename,
              content: Buffer.from(a.content).toString("base64"),
            })),
          }
        : {}),
    }),
  });

  const data = (await res.json().catch(() => null)) as
    | { messageId?: string; message?: string }
    | null;
  if (!res.ok) {
    throw new Error(data?.message || `Brevo error (${res.status})`);
  }

  return { messageId: data?.messageId || "brevo-ok", provider: "brevo" };
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function buildMimeBuffer(options: {
  from: string;
  to: string[];
  replyTo?: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: MailAttachment[];
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const composer = new MailComposer({
      from: options.from,
      to: options.to.join(", "),
      replyTo: options.replyTo,
      subject: options.subject,
      text: options.text,
      ...(options.html ? { html: options.html } : {}),
      attachments: options.attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.content),
        contentType: a.contentType || "application/octet-stream",
      })),
    });
    composer.compile().build((err, message) => {
      if (err) reject(err);
      else resolve(message);
    });
  });
}

async function sendViaSes(
  config: ResolvedMailConfig,
  input: SendMailInput
): Promise<SendMailResult> {
  const fromEmail = config.ses.fromEmail || config.fromEmail;
  const region = config.ses.region || "ap-south-1";
  if (!fromEmail || !region) {
    throw new Error("Amazon SES region and From Email are required.");
  }

  const from = formatFromAddress(config.fromName, fromEmail);
  const recipients = Array.isArray(input.to) ? input.to : [input.to];
  const html = input.html;
  const replyTo = input.replyTo || config.replyTo || undefined;

  if (config.ses.authMode === "smtp") {
    if (!config.ses.smtpUser || !config.ses.smtpPass) {
      throw new Error("Amazon SES SMTP username and password are required.");
    }
    const transporter = getSmtpTransporter({
      host: `email-smtp.${region}.amazonaws.com`,
      port: 587,
      secure: false,
      user: config.ses.smtpUser,
      pass: config.ses.smtpPass,
    });
    const info = await transporter.sendMail({
      from,
      to: recipients,
      replyTo,
      subject: input.subject,
      text: input.text,
      ...(html ? { html } : {}),
      attachments: input.attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.content),
        contentType: a.contentType || "application/octet-stream",
      })),
    });
    return { messageId: info.messageId || "ses-smtp-ok", provider: "ses" };
  }

  // IAM Access Key + Secret Key via Amazon SESv2 REST API (SigV4)
  if (!config.ses.accessKeyId || !config.ses.secretAccessKey) {
    throw new Error("Amazon SES Access Key ID and Secret Access Key are required.");
  }

  const rawMime = await buildMimeBuffer({
    from,
    to: recipients,
    replyTo,
    subject: input.subject,
    text: input.text,
    html,
    attachments: input.attachments,
  });

  const host = `email.${region}.amazonaws.com`;
  const path = "/v2/email/outbound-emails";
  const body = JSON.stringify({
    FromEmailAddress: from,
    Destination: { ToAddresses: recipients },
    ...(replyTo ? { ReplyToAddresses: [replyTo] } : {}),
    Content: {
      Raw: {
        Data: rawMime.toString("base64"),
      },
    },
  });

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);

  const canonicalHeaders =
    `content-type:application/json\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    "POST",
    path,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/ses/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.ses.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, "ses");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.ses.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`https://${host}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Amz-Date": amzDate,
      "X-Amz-Content-Sha256": payloadHash,
      Authorization: authorization,
    },
    body,
  });

  const data = (await res.json().catch(() => null)) as
    | { MessageId?: string; message?: string; Message?: string }
    | null;
  if (!res.ok) {
    throw new Error(data?.message || data?.Message || `Amazon SES error (${res.status})`);
  }

  return { messageId: data?.MessageId || "ses-api-ok", provider: "ses" };
}

/**
 * Unified app-wide mail sender. Uses the active provider configured in the
 * admin panel (Resend, Brevo, or Amazon SES), or falls back to `.env` SMTP.
 */
export async function sendMail(
  input: SendMailInput,
  options?: { provider?: MailProvider }
): Promise<SendMailResult> {
  const config = await getResolvedMailConfig();
  const targetProvider = options?.provider ?? config.activeProvider;

  if (targetProvider) {
    if (!isProviderConfigured(config, targetProvider)) {
      throw new Error(
        `${MAIL_PROVIDER_LABELS[targetProvider]} isn't fully configured yet. Check its credentials and From Email in Mail Management.`
      );
    }
    if (targetProvider === "resend") return sendViaResend(config, input);
    if (targetProvider === "brevo") return sendViaBrevo(config, input);
    return sendViaSes(config, input);
  }

  if (hasEnvSmtpFallback()) {
    const env = readEnvSmtp();
    const transporter = getSmtpTransporter(env);
    const info = await transporter.sendMail({
      from: env.from,
      to: input.to,
      replyTo: input.replyTo || undefined,
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
      attachments: input.attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.content),
        contentType: a.contentType || "application/octet-stream",
      })),
    });
    return { messageId: info.messageId || "smtp-ok", provider: "smtp" };
  }

  throw new Error(
    "No email provider is configured yet. Open Configuration in the admin panel to set up Resend, Brevo, or Amazon SES."
  );
}

export interface SendCertificateEmailInput {
  to: string;
  toName?: string;
  subject: string;
  text: string;
  attachmentFilename: string;
  attachmentBytes: Uint8Array;
  attachmentContentType?: "application/pdf" | "image/png";
}

export async function sendCertificateEmail(input: SendCertificateEmailInput) {
  return sendMail({
    to: input.to,
    toName: input.toName,
    subject: input.subject,
    text: input.text,
    attachments: [
      {
        filename: input.attachmentFilename,
        content: input.attachmentBytes,
        contentType: input.attachmentContentType || "application/pdf",
      },
    ],
  });
}
