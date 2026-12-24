export const MAIL_PROVIDERS = ["resend", "brevo", "ses"] as const;
export type MailProvider = (typeof MAIL_PROVIDERS)[number];

export type SesAuthMode = "iam" | "smtp";

export const MAIL_PROVIDER_LABELS: Record<MailProvider, string> = {
  resend: "Resend",
  brevo: "Brevo",
  ses: "Amazon SES",
};

export const AWS_SES_REGIONS = [
  { value: "ap-south-1", label: "Asia Pacific (Mumbai) · ap-south-1" },
  { value: "us-east-1", label: "US East (N. Virginia) · us-east-1" },
  { value: "us-east-2", label: "US East (Ohio) · us-east-2" },
  { value: "us-west-2", label: "US West (Oregon) · us-west-2" },
  { value: "eu-west-1", label: "Europe (Ireland) · eu-west-1" },
  { value: "eu-central-1", label: "Europe (Frankfurt) · eu-central-1" },
  { value: "ap-southeast-1", label: "Asia Pacific (Singapore) · ap-southeast-1" },
  { value: "ap-southeast-2", label: "Asia Pacific (Sydney) · ap-southeast-2" },
  { value: "ap-northeast-1", label: "Asia Pacific (Tokyo) · ap-northeast-1" },
] as const;

/** Safe masked configuration sent to the Admin Panel UI (never exposes secrets). */
export interface MailConfigView {
  activeProvider: MailProvider | null;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  sendRegistrationEmails: boolean;
  resend: {
    hasApiKey: boolean;
    apiKeyHint: string;
    fromEmail: string;
    configured: boolean;
  };
  brevo: {
    hasApiKey: boolean;
    apiKeyHint: string;
    fromEmail: string;
    configured: boolean;
  };
  ses: {
    authMode: SesAuthMode;
    region: string;
    accessKeyId: string;
    hasSecretAccessKey: boolean;
    secretAccessKeyHint: string;
    smtpUser: string;
    hasSmtpPass: boolean;
    smtpPassHint: string;
    fromEmail: string;
    configured: boolean;
  };
  envFallbackAvailable: boolean;
  updatedAt: string | null;
}

export interface MailerStatusView {
  configured: boolean;
  provider: MailProvider | "smtp" | null;
  providerLabel: string | null;
  from: string | null;
  source: "admin" | "env" | null;
}

export interface MailContentTemplates {
  registrationSubject: string;
  registrationBody: string;
  participationSubject: string;
  participationBody: string;
}

export const DEFAULT_REGISTRATION_SUBJECT = "Registration Confirmed: {{eventTitle}}";
export const DEFAULT_REGISTRATION_BODY = `Hi {{name}},

Your registration for {{eventTitle}} is confirmed!

Event: {{eventTitle}}
Registration ID: {{registrationId}}{{teamLine}}
Date: {{eventDate}}
Venue: {{venue}}

Please keep your Registration ID handy for check-in at the venue.

See you there,
Programming & Tech Skills Club (PTSC)`;

export const DEFAULT_PARTICIPATION_SUBJECT = "Thank you for participating in {{eventTitle}}";
export const DEFAULT_PARTICIPATION_BODY = `Hi {{name}},

Thank you for participating in {{eventTitle}} on {{eventDate}}!

Registration ID: {{registrationId}}

We appreciate your time, energy, and enthusiasm. Keep an eye on the PTSC portal for upcoming sessions and events.

Warm regards,
Programming & Tech Skills Club (PTSC)`;


/** Whether this looks like a real address. Blank or mistyped ones exist in old registrations. */
export function isEmailAddress(value: string | null | undefined) {
  return /^(?!\.)(?!.*\.\.)[A-Za-z0-9_'+\-.]*[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/.test(
    (value ?? "").trim()
  );
}
