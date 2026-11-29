import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import {
  DEFAULT_PARTICIPATION_BODY,
  DEFAULT_PARTICIPATION_SUBJECT,
  DEFAULT_REGISTRATION_BODY,
  DEFAULT_REGISTRATION_SUBJECT,
  MAIL_PROVIDERS,
  type MailConfigView,
  type MailContentTemplates,
  type MailProvider,
  type SesAuthMode,
} from "@/lib/mail/types";
import { Setting } from "@/models/Setting";

const SETTING_KEY = "mailServiceConfig";
const TEMPLATES_KEY = "mailEmailTemplates";
const CACHE_TTL_MS = 30_000;

interface StoredMailConfig {
  activeProvider: MailProvider | null;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  sendRegistrationEmails: boolean;
  resend: {
    apiKeyEnc: string;
    fromEmail: string;
  };
  brevo: {
    apiKeyEnc: string;
    fromEmail: string;
  };
  ses: {
    authMode: SesAuthMode;
    region: string;
    accessKeyId: string;
    secretAccessKeyEnc: string;
    smtpUser: string;
    smtpPassEnc: string;
    fromEmail: string;
  };
  updatedAt?: string | null;
}

export interface ResolvedMailConfig {
  activeProvider: MailProvider | null;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  sendRegistrationEmails: boolean;
  resend: { apiKey: string; fromEmail: string };
  brevo: { apiKey: string; fromEmail: string };
  ses: {
    authMode: SesAuthMode;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    smtpUser: string;
    smtpPass: string;
    fromEmail: string;
  };
  updatedAt: string | null;
}

const DEFAULT_STORED: StoredMailConfig = {
  activeProvider: null,
  fromName: "PTSC",
  fromEmail: "",
  replyTo: "",
  sendRegistrationEmails: true,
  resend: { apiKeyEnc: "", fromEmail: "" },
  brevo: { apiKeyEnc: "", fromEmail: "" },
  ses: {
    authMode: "iam",
    region: "ap-south-1",
    accessKeyId: "",
    secretAccessKeyEnc: "",
    smtpUser: "",
    smtpPassEnc: "",
    fromEmail: "",
  },
  updatedAt: null,
};

let cachedResolved: { data: ResolvedMailConfig; expiresAt: number } | null = null;

function encryptionKey(): Buffer {
  const secret = process.env.MAIL_ENCRYPTION_KEY || process.env.AUTH_SECRET || "";
  if (secret.length < 16) {
    throw new Error("AUTH_SECRET must be set to encrypt mail provider credentials.");
  }
  return createHash("sha256").update(`ptsc-mail:${secret}`).digest();
}

function encryptSecret(plain: string): string {
  const trimmed = plain.trim();
  if (!trimmed) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decryptSecret(payload: string | undefined): string {
  if (!payload) return "";
  const parts = payload.split(":");
  if (parts.length !== 3) return "";
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, "base64");
    const tag = Buffer.from(tagB64, "base64");
    const data = Buffer.from(dataB64, "base64");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

function maskSecret(plain: string): string {
  if (!plain) return "";
  if (plain.length <= 8) return "••••••••";
  return `${plain.slice(0, 4)}••••${plain.slice(-4)}`;
}

function normalizeStored(raw: unknown): StoredMailConfig {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const resendRaw = (obj.resend && typeof obj.resend === "object" ? obj.resend : {}) as Record<string, unknown>;
  const brevoRaw = (obj.brevo && typeof obj.brevo === "object" ? obj.brevo : {}) as Record<string, unknown>;
  const sesRaw = (obj.ses && typeof obj.ses === "object" ? obj.ses : {}) as Record<string, unknown>;

  const active =
    typeof obj.activeProvider === "string" &&
    MAIL_PROVIDERS.includes(obj.activeProvider as MailProvider)
      ? (obj.activeProvider as MailProvider)
      : null;

  return {
    activeProvider: active,
    fromName: typeof obj.fromName === "string" && obj.fromName.trim() ? obj.fromName.trim() : "PTSC",
    fromEmail: typeof obj.fromEmail === "string" ? obj.fromEmail.trim() : "",
    replyTo: typeof obj.replyTo === "string" ? obj.replyTo.trim() : "",
    sendRegistrationEmails:
      typeof obj.sendRegistrationEmails === "boolean" ? obj.sendRegistrationEmails : true,
    resend: {
      apiKeyEnc: typeof resendRaw.apiKeyEnc === "string" ? resendRaw.apiKeyEnc : "",
      fromEmail: typeof resendRaw.fromEmail === "string" ? resendRaw.fromEmail.trim() : "",
    },
    brevo: {
      apiKeyEnc: typeof brevoRaw.apiKeyEnc === "string" ? brevoRaw.apiKeyEnc : "",
      fromEmail: typeof brevoRaw.fromEmail === "string" ? brevoRaw.fromEmail.trim() : "",
    },
    ses: {
      authMode: sesRaw.authMode === "smtp" ? "smtp" : "iam",
      region:
        typeof sesRaw.region === "string" && sesRaw.region.trim()
          ? sesRaw.region.trim()
          : "ap-south-1",
      accessKeyId: typeof sesRaw.accessKeyId === "string" ? sesRaw.accessKeyId.trim() : "",
      secretAccessKeyEnc:
        typeof sesRaw.secretAccessKeyEnc === "string" ? sesRaw.secretAccessKeyEnc : "",
      smtpUser: typeof sesRaw.smtpUser === "string" ? sesRaw.smtpUser.trim() : "",
      smtpPassEnc: typeof sesRaw.smtpPassEnc === "string" ? sesRaw.smtpPassEnc : "",
      fromEmail: typeof sesRaw.fromEmail === "string" ? sesRaw.fromEmail.trim() : "",
    },
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : null,
  };
}

export function isProviderConfigured(
  config: ResolvedMailConfig,
  provider: MailProvider
): boolean {
  const effectiveFrom =
    provider === "resend"
      ? config.resend.fromEmail || config.fromEmail
      : provider === "brevo"
        ? config.brevo.fromEmail || config.fromEmail
        : config.ses.fromEmail || config.fromEmail;

  if (!effectiveFrom || !effectiveFrom.includes("@")) return false;

  if (provider === "resend") return Boolean(config.resend.apiKey);
  if (provider === "brevo") return Boolean(config.brevo.apiKey);

  // Amazon SES
  if (!config.ses.region) return false;
  if (config.ses.authMode === "smtp") {
    return Boolean(config.ses.smtpUser && config.ses.smtpPass);
  }
  return Boolean(config.ses.accessKeyId && config.ses.secretAccessKey);
}

export function hasEnvSmtpFallback(): boolean {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim() || user;
  return Boolean(host && user && pass && from);
}

export async function getResolvedMailConfig(bypassCache = false): Promise<ResolvedMailConfig> {
  if (!bypassCache && cachedResolved && cachedResolved.expiresAt > Date.now()) {
    return cachedResolved.data;
  }

  await connectDB();
  const doc = await Setting.findOne({ key: SETTING_KEY }).lean();
  const stored = normalizeStored(doc?.value ?? DEFAULT_STORED);

  const resolved: ResolvedMailConfig = {
    activeProvider: stored.activeProvider,
    fromName: stored.fromName,
    fromEmail: stored.fromEmail,
    replyTo: stored.replyTo,
    sendRegistrationEmails: stored.sendRegistrationEmails,
    resend: {
      apiKey: decryptSecret(stored.resend.apiKeyEnc),
      fromEmail: stored.resend.fromEmail,
    },
    brevo: {
      apiKey: decryptSecret(stored.brevo.apiKeyEnc),
      fromEmail: stored.brevo.fromEmail,
    },
    ses: {
      authMode: stored.ses.authMode,
      region: stored.ses.region,
      accessKeyId: stored.ses.accessKeyId,
      secretAccessKey: decryptSecret(stored.ses.secretAccessKeyEnc),
      smtpUser: stored.ses.smtpUser,
      smtpPass: decryptSecret(stored.ses.smtpPassEnc),
      fromEmail: stored.ses.fromEmail,
    },
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : stored.updatedAt ?? null,
  };

  cachedResolved = { data: resolved, expiresAt: Date.now() + CACHE_TTL_MS };
  return resolved;
}

export async function getMailConfigView(): Promise<MailConfigView> {
  const resolved = await getResolvedMailConfig(true);
  return {
    activeProvider: resolved.activeProvider,
    fromName: resolved.fromName,
    fromEmail: resolved.fromEmail,
    replyTo: resolved.replyTo,
    sendRegistrationEmails: resolved.sendRegistrationEmails,
    resend: {
      hasApiKey: Boolean(resolved.resend.apiKey),
      apiKeyHint: maskSecret(resolved.resend.apiKey),
      fromEmail: resolved.resend.fromEmail,
      configured: isProviderConfigured(resolved, "resend"),
    },
    brevo: {
      hasApiKey: Boolean(resolved.brevo.apiKey),
      apiKeyHint: maskSecret(resolved.brevo.apiKey),
      fromEmail: resolved.brevo.fromEmail,
      configured: isProviderConfigured(resolved, "brevo"),
    },
    ses: {
      authMode: resolved.ses.authMode,
      region: resolved.ses.region,
      accessKeyId: resolved.ses.accessKeyId,
      hasSecretAccessKey: Boolean(resolved.ses.secretAccessKey),
      secretAccessKeyHint: maskSecret(resolved.ses.secretAccessKey),
      smtpUser: resolved.ses.smtpUser,
      hasSmtpPass: Boolean(resolved.ses.smtpPass),
      smtpPassHint: maskSecret(resolved.ses.smtpPass),
      fromEmail: resolved.ses.fromEmail,
      configured: isProviderConfigured(resolved, "ses"),
    },
    envFallbackAvailable: hasEnvSmtpFallback(),
    updatedAt: resolved.updatedAt,
  };
}

const optionalEmail = z
  .string()
  .trim()
  .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Invalid email address.")
  .optional();

export const mailConfigUpdateSchema = z.object({
  activeProvider: z.enum(MAIL_PROVIDERS).nullable(),
  fromName: z.string().trim().max(100).default("PTSC"),
  fromEmail: optionalEmail.default(""),
  replyTo: optionalEmail.default(""),
  sendRegistrationEmails: z.boolean().default(true),
  resend: z
    .object({
      apiKey: z.string().trim().max(300).optional(),
      clearApiKey: z.boolean().optional(),
      fromEmail: optionalEmail.default(""),
    })
    .optional(),
  brevo: z
    .object({
      apiKey: z.string().trim().max(300).optional(),
      clearApiKey: z.boolean().optional(),
      fromEmail: optionalEmail.default(""),
    })
    .optional(),
  ses: z
    .object({
      authMode: z.enum(["iam", "smtp"]).optional(),
      region: z.string().trim().max(40).optional(),
      accessKeyId: z.string().trim().max(120).optional(),
      secretAccessKey: z.string().trim().max(300).optional(),
      clearSecretAccessKey: z.boolean().optional(),
      smtpUser: z.string().trim().max(160).optional(),
      smtpPass: z.string().trim().max(300).optional(),
      clearSmtpPass: z.boolean().optional(),
      fromEmail: optionalEmail.default(""),
    })
    .optional(),
});

export type MailConfigUpdateInput = z.infer<typeof mailConfigUpdateSchema>;

export async function saveMailConfig(input: MailConfigUpdateInput): Promise<MailConfigView> {
  await connectDB();
  const existingDoc = await Setting.findOne({ key: SETTING_KEY }).lean();
  const prev = normalizeStored(existingDoc?.value ?? DEFAULT_STORED);

  const nextStored: StoredMailConfig = {
    activeProvider: input.activeProvider,
    fromName: input.fromName || "PTSC",
    fromEmail: input.fromEmail ?? "",
    replyTo: input.replyTo ?? "",
    sendRegistrationEmails: input.sendRegistrationEmails,
    resend: {
      apiKeyEnc: input.resend?.clearApiKey
        ? ""
        : input.resend?.apiKey
          ? encryptSecret(input.resend.apiKey)
          : prev.resend.apiKeyEnc,
      fromEmail: input.resend?.fromEmail ?? prev.resend.fromEmail,
    },
    brevo: {
      apiKeyEnc: input.brevo?.clearApiKey
        ? ""
        : input.brevo?.apiKey
          ? encryptSecret(input.brevo.apiKey)
          : prev.brevo.apiKeyEnc,
      fromEmail: input.brevo?.fromEmail ?? prev.brevo.fromEmail,
    },
    ses: {
      authMode: input.ses?.authMode ?? prev.ses.authMode,
      region: input.ses?.region || prev.ses.region || "ap-south-1",
      accessKeyId:
        input.ses?.accessKeyId !== undefined ? input.ses.accessKeyId : prev.ses.accessKeyId,
      secretAccessKeyEnc: input.ses?.clearSecretAccessKey
        ? ""
        : input.ses?.secretAccessKey
          ? encryptSecret(input.ses.secretAccessKey)
          : prev.ses.secretAccessKeyEnc,
      smtpUser:
        input.ses?.smtpUser !== undefined ? input.ses.smtpUser : prev.ses.smtpUser,
      smtpPassEnc: input.ses?.clearSmtpPass
        ? ""
        : input.ses?.smtpPass
          ? encryptSecret(input.ses.smtpPass)
          : prev.ses.smtpPassEnc,
      fromEmail: input.ses?.fromEmail ?? prev.ses.fromEmail,
    },
    updatedAt: new Date().toISOString(),
  };

  await Setting.updateOne(
    { key: SETTING_KEY },
    { $set: { value: nextStored } },
    { upsert: true }
  );

  cachedResolved = null;
  return getMailConfigView();
}

let cachedTemplates: { data: MailContentTemplates; expiresAt: number } | null = null;

export const mailTemplatesSchema = z.object({
  registrationSubject: z.string().trim().min(1, "Registration subject is required.").max(240),
  registrationBody: z.string().trim().min(1, "Registration body is required.").max(10000),
  participationSubject: z.string().trim().min(1, "Participation subject is required.").max(240),
  participationBody: z.string().trim().min(1, "Participation body is required.").max(10000),
});

export async function getMailTemplates(bypassCache = false): Promise<MailContentTemplates> {
  if (!bypassCache && cachedTemplates && cachedTemplates.expiresAt > Date.now()) {
    return cachedTemplates.data;
  }

  await connectDB();
  const doc = await Setting.findOne({ key: TEMPLATES_KEY }).lean();
  const raw =
    doc?.value && typeof doc.value === "object"
      ? (doc.value as Record<string, unknown>)
      : {};

  const templates: MailContentTemplates = {
    registrationSubject:
      typeof raw.registrationSubject === "string" && raw.registrationSubject.trim()
        ? raw.registrationSubject
        : DEFAULT_REGISTRATION_SUBJECT,
    registrationBody:
      typeof raw.registrationBody === "string" && raw.registrationBody.trim()
        ? raw.registrationBody
        : DEFAULT_REGISTRATION_BODY,
    participationSubject:
      typeof raw.participationSubject === "string" && raw.participationSubject.trim()
        ? raw.participationSubject
        : DEFAULT_PARTICIPATION_SUBJECT,
    participationBody:
      typeof raw.participationBody === "string" && raw.participationBody.trim()
        ? raw.participationBody
        : DEFAULT_PARTICIPATION_BODY,
  };

  cachedTemplates = { data: templates, expiresAt: Date.now() + CACHE_TTL_MS };
  return templates;
}

export async function saveMailTemplates(
  input: MailContentTemplates
): Promise<MailContentTemplates> {
  await connectDB();
  await Setting.updateOne(
    { key: TEMPLATES_KEY },
    { $set: { value: input } },
    { upsert: true }
  );
  cachedTemplates = null;
  return getMailTemplates(true);
}
