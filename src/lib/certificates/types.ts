export type StandardFontKey =
  | "Helvetica"
  | "Helvetica-Bold"
  | "Helvetica-Oblique"
  | "Helvetica-BoldOblique"
  | "Times-Roman"
  | "Times-Bold"
  | "Times-Italic"
  | "Times-BoldItalic"
  | "Courier"
  | "Courier-Bold"
  | "Courier-Oblique"
  | "Courier-BoldOblique";

export type TextAlign = "left" | "center" | "right";
export type TextTransform = "none" | "uppercase" | "lowercase" | "titlecase";

export interface CertificateField {
  id: string;
  /** Human-readable label shown in the layers list and inspector. */
  label: string;
  /**
   * Placeholder token or composite template string, e.g. "{{name}}" or
   * "{{branch}} · Year {{year}}".
   */
  template: string;
  /** Top-left X coordinate in PDF points (0 = left edge). */
  x: number;
  /** Top-left Y coordinate in PDF points (0 = top edge). */
  y: number;
  /** Bounding box width in PDF points (used for alignment & auto-fit). */
  width: number;
  /** Font size in PDF points. */
  fontSize: number;
  /** Standard PDF font key or custom font key prefixed with "custom:". */
  fontFamily: string;
  /** Hex color, e.g. "#111827". */
  color: string;
  align: TextAlign;
  transform: TextTransform;
  /** Automatically shrink font size when rendered text exceeds `width`. */
  autoFit: boolean;
  /** Opacity from 0.1 to 1. */
  opacity: number;
  /** Whether the field is locked on the studio canvas. */
  locked?: boolean;
  /** Whether the field is visible when rendering. */
  hidden?: boolean;
}

export interface CertificateCustomFont {
  key: string;
  name: string;
  fileName: string;
}

export interface CertificateTemplateSummary {
  id: string;
  eventId: string | null;
  name: string;
  fileName: string;
  fileSize: number;
  pageWidth: number;
  pageHeight: number;
  fields: CertificateField[];
  customFonts: CertificateCustomFont[];
  emailSubject: string;
  emailBody: string;
  updatedAt: string | null;
  createdAt: string | null;
}

export interface CertificateParticipant {
  /** Unique client/row ID (`${registrationId}:${index}` or `csv:${index}`). */
  id: string;
  /** EventRegistration Mongo ObjectId (null for CSV/manual participants). */
  registrationObjectId: string | null;
  registrationId: string;
  name: string;
  email: string;
  rollNo: string;
  branch: string;
  year: string;
  contactNo: string;
  gender: string;
  teamName: string;
  role: string;
  attended: boolean;
  certificateId: string;
  alreadyMailed: boolean;
  mailedAt: string | null;
  source: "event" | "csv" | "manual";
  /** Additional flat fields (custom form answers, CSV columns, overrides). */
  extra: Record<string, string>;
}

export interface StandardFontOption {
  value: StandardFontKey;
  label: string;
  cssFamily: string;
  cssWeight: number;
  cssStyle: "normal" | "italic";
}

export const STANDARD_FONTS: StandardFontOption[] = [
  { value: "Helvetica", label: "Helvetica (Sans)", cssFamily: "Helvetica, Arial, sans-serif", cssWeight: 400, cssStyle: "normal" },
  { value: "Helvetica-Bold", label: "Helvetica Bold", cssFamily: "Helvetica, Arial, sans-serif", cssWeight: 700, cssStyle: "normal" },
  { value: "Helvetica-Oblique", label: "Helvetica Italic", cssFamily: "Helvetica, Arial, sans-serif", cssWeight: 400, cssStyle: "italic" },
  { value: "Helvetica-BoldOblique", label: "Helvetica Bold Italic", cssFamily: "Helvetica, Arial, sans-serif", cssWeight: 700, cssStyle: "italic" },
  { value: "Times-Roman", label: "Times Roman (Serif)", cssFamily: "'Times New Roman', Georgia, serif", cssWeight: 400, cssStyle: "normal" },
  { value: "Times-Bold", label: "Times Bold", cssFamily: "'Times New Roman', Georgia, serif", cssWeight: 700, cssStyle: "normal" },
  { value: "Times-Italic", label: "Times Italic", cssFamily: "'Times New Roman', Georgia, serif", cssWeight: 400, cssStyle: "italic" },
  { value: "Times-BoldItalic", label: "Times Bold Italic", cssFamily: "'Times New Roman', Georgia, serif", cssWeight: 700, cssStyle: "italic" },
  { value: "Courier", label: "Courier (Mono)", cssFamily: "'Courier New', monospace", cssWeight: 400, cssStyle: "normal" },
  { value: "Courier-Bold", label: "Courier Bold", cssFamily: "'Courier New', monospace", cssWeight: 700, cssStyle: "normal" },
  { value: "Courier-Oblique", label: "Courier Italic", cssFamily: "'Courier New', monospace", cssWeight: 400, cssStyle: "italic" },
  { value: "Courier-BoldOblique", label: "Courier Bold Italic", cssFamily: "'Courier New', monospace", cssWeight: 700, cssStyle: "italic" },
];

export interface FieldTokenPreset {
  key: string;
  label: string;
  template: string;
  sample: string;
  group: "participant" | "event" | "custom";
  defaultSize?: number;
  defaultFont?: StandardFontKey;
}

export const BUILTIN_FIELD_PRESETS: FieldTokenPreset[] = [
  { key: "name", label: "Participant Name", template: "{{name}}", sample: "Aarav Sharma", group: "participant", defaultSize: 32, defaultFont: "Times-Bold" },
  { key: "rollNo", label: "Roll Number", template: "{{rollNo}}", sample: "230101042", group: "participant", defaultSize: 16, defaultFont: "Helvetica" },
  { key: "branch", label: "Branch", template: "{{branch}}", sample: "CSE", group: "participant", defaultSize: 16, defaultFont: "Helvetica" },
  { key: "year", label: "Year", template: "{{year}}", sample: "2nd Year", group: "participant", defaultSize: 16, defaultFont: "Helvetica" },
  { key: "email", label: "Email", template: "{{email}}", sample: "aarav@example.edu", group: "participant", defaultSize: 13, defaultFont: "Helvetica" },
  { key: "teamName", label: "Team Name", template: "{{teamName}}", sample: "Binary Wizards", group: "participant", defaultSize: 18, defaultFont: "Helvetica-Bold" },
  { key: "role", label: "Role (Leader / Member)", template: "{{role}}", sample: "Team Leader", group: "participant", defaultSize: 14, defaultFont: "Helvetica" },
  { key: "registrationId", label: "Registration ID", template: "{{registrationId}}", sample: "PTSC26E104", group: "participant", defaultSize: 12, defaultFont: "Courier-Bold" },
  { key: "eventTitle", label: "Event Title", template: "{{eventTitle}}", sample: "HackFest '26", group: "event", defaultSize: 20, defaultFont: "Helvetica-Bold" },
  { key: "eventDate", label: "Event Date", template: "{{eventDate}}", sample: "29 Nov 2026", group: "event", defaultSize: 14, defaultFont: "Helvetica" },
  { key: "venue", label: "Venue", template: "{{venue}}", sample: "Main Auditorium", group: "event", defaultSize: 14, defaultFont: "Helvetica" },
  { key: "issueDate", label: "Issue Date", template: "{{issueDate}}", sample: "29 Nov 2026", group: "event", defaultSize: 12, defaultFont: "Helvetica" },
  { key: "certificateId", label: "Certificate ID", template: "{{certificateId}}", sample: "PTSC-CERT-8F4A2C", group: "event", defaultSize: 10, defaultFont: "Courier" },
];

export type CertificateAttachmentFormat = "pdf" | "png";

export const DEFAULT_EMAIL_SUBJECT = "Your Certificate for {{eventTitle}}";
export const DEFAULT_EMAIL_BODY = `Hi {{name}},

Congratulations and thank you for being an active part of {{eventTitle}}!

Your personalized certificate is attached to this email for your records.

Certificate ID: {{certificateId}}
Event: {{eventTitle}}
Date: {{eventDate}}

We appreciate your enthusiasm and look forward to seeing you at upcoming sessions and events.

Warm regards,
Programming & Tech Skills Club (PTSC)`;

export function createDeterministicCertificateId(
  eventKey: string,
  uniqueSeed: string
): string {
  // FNV-1a 32-bit hash so every participant gets a stable, compact, verifiable ID.
  let hash = 0x811c9dc5;
  const input = `${eventKey}:${uniqueSeed}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `PTSC-CERT-${hex}`;
}

export function participantDataMap(
  p: CertificateParticipant,
  eventMeta: { title: string; date: string; venue: string; issueDate: string }
): Record<string, string> {
  return {
    ...p.extra,
    name: p.name,
    email: p.email,
    rollNo: p.rollNo,
    branch: p.branch,
    year: p.year,
    contactNo: p.contactNo,
    gender: p.gender,
    teamName: p.teamName,
    role: p.role,
    registrationId: p.registrationId,
    certificateId: p.certificateId,
    eventTitle: eventMeta.title,
    eventDate: eventMeta.date,
    venue: eventMeta.venue,
    issueDate: eventMeta.issueDate,
  };
}

export function interpolateTemplate(
  template: string,
  data: Record<string, string>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key: string) => {
    return data[key] ?? "";
  });
}

export function applyTextTransform(text: string, transform: TextTransform): string {
  switch (transform) {
    case "uppercase":
      return text.toUpperCase();
    case "lowercase":
      return text.toLowerCase();
    case "titlecase":
      return text.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    default:
      return text;
  }
}

export function sanitizeFilename(name: string, fallback = "certificate"): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}
