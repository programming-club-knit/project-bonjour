import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  applyTextTransform,
  interpolateTemplate,
  type CertificateField,
  type StandardFontKey,
} from "./types";

const STANDARD_FONT_MAP: Record<StandardFontKey, StandardFonts> = {
  Helvetica: StandardFonts.Helvetica,
  "Helvetica-Bold": StandardFonts.HelveticaBold,
  "Helvetica-Oblique": StandardFonts.HelveticaOblique,
  "Helvetica-BoldOblique": StandardFonts.HelveticaBoldOblique,
  "Times-Roman": StandardFonts.TimesRoman,
  "Times-Bold": StandardFonts.TimesRomanBold,
  "Times-Italic": StandardFonts.TimesRomanItalic,
  "Times-BoldItalic": StandardFonts.TimesRomanBoldItalic,
  Courier: StandardFonts.Courier,
  "Courier-Bold": StandardFonts.CourierBold,
  "Courier-Oblique": StandardFonts.CourierOblique,
  "Courier-BoldOblique": StandardFonts.CourierBoldOblique,
};

function parseHexColor(hex: string) {
  const cleaned = hex.replace("#", "").trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return rgb(0.07, 0.09, 0.15);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

/**
 * Standard PDF fonts use WinAnsi encoding, which rejects smart punctuation or
 * non-Latin characters. Normalize common punctuation and drop unencodable
 * glyphs when a custom Unicode font isn't in use.
 */
function toWinAnsiSafe(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");
}

export type FontBytesMap = Record<string, Uint8Array | ArrayBuffer>;

async function resolveFontCache(
  pdfDoc: PDFDocument,
  fields: CertificateField[],
  customFonts?: FontBytesMap
): Promise<Map<string, { font: PDFFont; isCustom: boolean }>> {
  const cache = new Map<string, { font: PDFFont; isCustom: boolean }>();
  const neededFamilies = new Set(
    fields.filter((f) => !f.hidden).map((f) => f.fontFamily || "Helvetica-Bold")
  );

  let fontkitRegistered = false;
  for (const family of neededFamilies) {
    if (family.startsWith("custom:") && customFonts) {
      const key = family.slice("custom:".length);
      const bytes = customFonts[key];
      if (bytes) {
        if (!fontkitRegistered) {
          pdfDoc.registerFontkit(fontkit);
          fontkitRegistered = true;
        }
        const font = await pdfDoc.embedFont(bytes, { subset: true });
        cache.set(family, { font, isCustom: true });
        continue;
      }
    }
    const stdKey = (
      family in STANDARD_FONT_MAP ? family : "Helvetica-Bold"
    ) as StandardFontKey;
    const font = await pdfDoc.embedFont(STANDARD_FONT_MAP[stdKey]);
    cache.set(family, { font, isCustom: false });
  }

  return cache;
}

function drawFieldsOnPage(
  page: PDFPage,
  fields: CertificateField[],
  data: Record<string, string>,
  fontCache: Map<string, { font: PDFFont; isCustom: boolean }>
) {
  const { height: pageHeight } = page.getSize();

  for (const field of fields) {
    if (field.hidden) continue;
    const rawText = interpolateTemplate(field.template, data);
    const transformed = applyTextTransform(rawText, field.transform).trim();
    if (!transformed) continue;

    const entry = fontCache.get(field.fontFamily || "Helvetica-Bold");
    if (!entry) continue;
    const { font, isCustom } = entry;
    const text = isCustom ? transformed : toWinAnsiSafe(transformed);
    if (!text) continue;

    const color = parseHexColor(field.color);
    const opacity = Math.min(1, Math.max(0.05, field.opacity ?? 1));
    const lines = text.split(/\r?\n/);

    let size = Math.max(6, field.fontSize || 16);
    if (field.autoFit && field.width > 0) {
      const widest = Math.max(...lines.map((line) => font.widthOfTextAtSize(line, size)));
      if (widest > field.width) {
        size = Math.max(6, size * (field.width / widest) * 0.98);
      }
    }

    const capHeight = font.heightAtSize(size, { descender: false });
    const topOffset = Math.max(capHeight, size * 0.84);
    const lineHeight = size * 1.2;

    lines.forEach((line, idx) => {
      if (!line) return;
      const lineWidth = font.widthOfTextAtSize(line, size);
      let drawX = field.x;
      if (field.align === "center") {
        drawX = field.x + (field.width - lineWidth) / 2;
      } else if (field.align === "right") {
        drawX = field.x + field.width - lineWidth;
      }
      const drawY = pageHeight - field.y - topOffset - idx * lineHeight;

      page.drawText(line, {
        x: drawX,
        y: drawY,
        size,
        font,
        color,
        opacity,
      });
    });
  }
}

/**
 * Generates a single filled PDF certificate as bytes. Works identically in both
 * browser and Node.js.
 */
export async function renderCertificatePdf(
  templateBytes: Uint8Array | ArrayBuffer,
  fields: CertificateField[],
  data: Record<string, string>,
  customFonts?: FontBytesMap
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(templateBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  if (pages.length === 0) {
    throw new Error("The PDF template has no pages.");
  }

  const fontCache = await resolveFontCache(pdfDoc, fields, customFonts);
  drawFieldsOnPage(pages[0], fields, data, fontCache);
  return pdfDoc.save();
}

/**
 * Generates a single multi-page PDF containing one filled certificate per row.
 * Copies page 0 of the template once per recipient into a fresh PDFDocument.
 */
export async function mergeCertificatesPdf(
  templateBytes: Uint8Array | ArrayBuffer,
  fields: CertificateField[],
  rows: Record<string, string>[],
  customFonts?: FontBytesMap,
  onProgress?: (completed: number, total: number) => void
): Promise<Uint8Array> {
  const sourceDoc = await PDFDocument.load(templateBytes, { ignoreEncryption: true });
  if (sourceDoc.getPageCount() === 0) {
    throw new Error("The PDF template has no pages.");
  }

  const outDoc = await PDFDocument.create();
  const fontCache = await resolveFontCache(outDoc, fields, customFonts);

  for (let i = 0; i < rows.length; i++) {
    const [copiedPage] = await outDoc.copyPages(sourceDoc, [0]);
    outDoc.addPage(copiedPage);
    drawFieldsOnPage(copiedPage, fields, rows[i], fontCache);
    onProgress?.(i + 1, rows.length);
  }

  return outDoc.save();
}
