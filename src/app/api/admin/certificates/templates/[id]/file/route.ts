import { connection } from "next/server";
import { connectDB } from "@/lib/db";
import { requireStaff, serverError } from "@/lib/auth/require-admin";
import { isObjectId, notFound } from "@/lib/server/query";
import { toUint8Array } from "@/lib/server/certificates";
import { CertificateTemplate } from "@/models/CertificateTemplate";

type Context = { params: Promise<{ id: string }> };

// GET /api/admin/certificates/templates/:id/file
// Streams the stored PDF template bytes to the studio canvas.
export async function GET(_request: Request, { params }: Context) {
  await connection();
  const { id } = await params;
  if (!isObjectId(id)) return notFound("Template not found.");

  try {
    const auth = await requireStaff();
    if ("response" in auth) return auth.response;

    await connectDB();
    const doc = await CertificateTemplate.findById(id, "pdfData fileName").lean();
    if (!doc || !doc.pdfData) return notFound("Template file not found.");

    const bytes = toUint8Array(doc.pdfData);
    if (bytes.byteLength === 0) return notFound("Template file is empty.");
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const rawName = (doc.fileName || "template.pdf").replace(/[\r\n"]/g, "");
    const asciiFallback = rawName.replace(/[^\x20-\x7E]/g, "-") || "template.pdf";
    const encodedName = encodeURIComponent(rawName);
    return new Response(copy, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${asciiFallback}"; filename*=UTF-8''${encodedName}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return serverError("Streaming template PDF failed", error);
  }
}
