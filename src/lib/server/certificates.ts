import "server-only";
import { z } from "zod";
import type { CertificateTemplateDoc } from "@/models/CertificateTemplate";
import type {
  CertificateField,
  CertificateTemplateSummary,
} from "@/lib/certificates/types";

export const MAX_PDF_MB = 8;
export const MAX_PDF_BYTES = MAX_PDF_MB * 1024 * 1024;
export const MAX_FONT_MB = 4;
export const MAX_FONT_BYTES = MAX_FONT_MB * 1024 * 1024;

export const certificateFieldSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(120),
  template: z.string().max(500),
  x: z.number().finite().min(-500).max(10000),
  y: z.number().finite().min(-500).max(10000),
  width: z.number().finite().min(20).max(10000),
  fontSize: z.number().finite().min(6).max(200),
  fontFamily: z.string().min(1).max(120),
  color: z.string().regex(/^#[0-9a-fA-F]{3,6}$/),
  align: z.enum(["left", "center", "right"]),
  transform: z.enum(["none", "uppercase", "lowercase", "titlecase"]),
  autoFit: z.boolean(),
  opacity: z.number().finite().min(0.05).max(1),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

export const patchTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  eventId: z.string().nullable().optional(),
  fields: z.array(certificateFieldSchema).max(60).optional(),
  emailSubject: z.string().max(240).optional(),
  emailBody: z.string().max(10000).optional(),
  removeFontKey: z.string().max(100).optional(),
});

type TemplateRecord = CertificateTemplateDoc & {
  _id: { toString(): string };
};

export function toTemplateSummary(doc: TemplateRecord): CertificateTemplateSummary {
  return {
    id: doc._id.toString(),
    eventId: doc.eventId ? doc.eventId.toString() : null,
    name: doc.name,
    fileName: doc.fileName,
    fileSize: doc.fileSize,
    pageWidth: doc.pageWidth,
    pageHeight: doc.pageHeight,
    fields: (doc.fields ?? []).map((f) => ({
      id: f.id,
      label: f.label,
      template: f.template,
      x: f.x,
      y: f.y,
      width: f.width,
      fontSize: f.fontSize,
      fontFamily: f.fontFamily,
      color: f.color,
      align: f.align,
      transform: f.transform,
      autoFit: f.autoFit,
      opacity: f.opacity,
      locked: Boolean(f.locked),
      hidden: Boolean(f.hidden),
    })),
    customFonts: (doc.customFonts ?? []).map((f) => ({
      key: f.key,
      name: f.name,
      fileName: f.fileName,
    })),
    emailSubject: doc.emailSubject ?? "Your Certificate for {{eventTitle}}",
    emailBody: doc.emailBody ?? "",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

/**
 * Extracts raw bytes from either a Node Buffer/Uint8Array or a MongoDB BSON
 * Binary wrapper returned by Mongoose `.lean()` queries.
 */
export function toUint8Array(raw: unknown): Uint8Array {
  if (!raw) return new Uint8Array(0);
  if (raw instanceof Uint8Array) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (typeof raw === "object") {
    const maybeBinary = raw as {
      value?: (asRaw?: boolean) => unknown;
      buffer?: unknown;
      position?: number;
    };
    if (typeof maybeBinary.value === "function") {
      const val = maybeBinary.value(true);
      if (val instanceof Uint8Array) {
        return new Uint8Array(val.buffer, val.byteOffset, val.byteLength);
      }
    }
    if (maybeBinary.buffer instanceof Uint8Array) {
      const end =
        typeof maybeBinary.position === "number"
          ? maybeBinary.position
          : maybeBinary.buffer.byteLength;
      return new Uint8Array(
        maybeBinary.buffer.buffer,
        maybeBinary.buffer.byteOffset,
        end
      );
    }
  }
  return new Uint8Array(0);
}

export function defaultStarterFields(
  pageWidth: number,
  pageHeight: number
): CertificateField[] {
  return [
    {
      id: "field-name",
      label: "Participant Name",
      template: "{{name}}",
      x: Math.round(pageWidth * 0.15),
      y: Math.round(pageHeight * 0.44),
      width: Math.round(pageWidth * 0.7),
      fontSize: 32,
      fontFamily: "Times-Bold",
      color: "#111827",
      align: "center",
      transform: "none",
      autoFit: true,
      opacity: 1,
    },
  ];
}
