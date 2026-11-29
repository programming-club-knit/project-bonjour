import { connection } from "next/server";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { isObjectId, notFound } from "@/lib/server/query";
import { toUint8Array } from "@/lib/server/certificates";
import { CertificateTemplate } from "@/models/CertificateTemplate";

type Context = { params: Promise<{ id: string; fontKey: string }> };

// GET /api/admin/certificates/templates/:id/fonts/:fontKey
// Serves an uploaded custom TTF/OTF font so the studio canvas can render it accurately.
export async function GET(_request: Request, { params }: Context) {
  await connection();
  const { id, fontKey } = await params;
  if (!isObjectId(id)) return notFound("Template not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const doc = await CertificateTemplate.findById(id, "customFonts").lean();
    const font = doc?.customFonts?.find((f) => f.key === fontKey);
    if (!font || !font.fontData) return notFound("Font not found.");

    const bytes = toUint8Array(font.fontData);
    if (bytes.byteLength === 0) return notFound("Font data is empty.");
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const isOtf = font.fileName.toLowerCase().endsWith(".otf");
    return new Response(copy, {
      headers: {
        "Content-Type": isOtf ? "font/otf" : "font/ttf",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return serverError("Loading custom font failed", error);
  }
}
