"use client";

import { renderCertificatePdf, type FontBytesMap } from "./render";
import type { CertificateField } from "./types";

type PdfJsModule = typeof import("pdfjs-dist");

let pdfjsPromise: Promise<PdfJsModule> | null = null;
let sharedWorker: InstanceType<PdfJsModule["PDFWorker"]> | null = null;

// Cache rendered page-1 Blob URLs by the exact Uint8Array instance so
// switching tabs or React Strict Mode remounts reuse the rendered image in 0ms.
const previewUrlCache = new WeakMap<Uint8Array, Promise<string>>();

const MAX_PREVIEW_SIDE_PX = 1600;

export function getPdfJs(): Promise<PdfJsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return mod;
    });
  }
  return pdfjsPromise;
}

/** Preloads pdfjs-dist in the background so the first PDF opens immediately. */
export function warmPdfPreview(): void {
  if (typeof window === "undefined") return;
  void getPdfJs().then((pdfjs) => {
    if (!sharedWorker) {
      sharedWorker = new pdfjs.PDFWorker();
    }
  });
}

function canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not encode PDF preview image."));
          return;
        }
        resolve(URL.createObjectURL(blob));
      },
      "image/webp",
      0.92
    );
  });
}

/**
 * Renders page 1 of a PDF into a cached WebP Blob URL capped at 1600px on its
 * longest side so large Canva/Figma exports render fast without stalling the UI.
 */
export function renderPdfFirstPagePreview(pdfBytes: Uint8Array): Promise<string> {
  const cached = previewUrlCache.get(pdfBytes);
  if (cached) return cached;

  const taskPromise = (async () => {
    const pdfjs = await getPdfJs();
    if (!sharedWorker || sharedWorker.destroyed) {
      sharedWorker = new pdfjs.PDFWorker();
    }

    const loadingTask = pdfjs.getDocument({
      data: pdfBytes.slice(),
      worker: sharedWorker,
      useSystemFonts: true,
      disableAutoFetch: true,
      disableStream: true,
    });

    try {
      const pdf = await loadingTask.promise;
      const page = await pdf.getPage(1);

      const baseViewport = page.getViewport({ scale: 1 });
      const longestSide = Math.max(baseViewport.width, baseViewport.height, 1);
      const scale = Math.min(2, Math.max(0.5, MAX_PREVIEW_SIDE_PX / longestSide));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Canvas 2D context unavailable.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: context,
        viewport,
        canvas,
      }).promise;

      page.cleanup();
      return await canvasToObjectUrl(canvas);
    } finally {
      void loadingTask.destroy();
    }
  })().catch((err) => {
    previewUrlCache.delete(pdfBytes);
    throw err;
  });

  previewUrlCache.set(pdfBytes, taskPromise);
  return taskPromise;
}

/**
 * Renders page 1 of a filled PDF to crisp PNG bytes using pdfjs-dist so
 * emailed/downloaded PNG certificates match the PDF typography 1:1.
 */
export async function renderPdfBytesToPngBytes(
  filledPdfBytes: Uint8Array,
  maxSidePx = 1800
): Promise<Uint8Array> {
  const pdfjs = await getPdfJs();
  if (!sharedWorker || sharedWorker.destroyed) {
    sharedWorker = new pdfjs.PDFWorker();
  }

  const loadingTask = pdfjs.getDocument({
    data: filledPdfBytes.slice(),
    worker: sharedWorker,
    useSystemFonts: true,
    disableAutoFetch: true,
    disableStream: true,
  });

  try {
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);

    const baseViewport = page.getViewport({ scale: 1 });
    const longestSide = Math.max(baseViewport.width, baseViewport.height, 1);
    const scale = Math.min(2.4, Math.max(0.75, maxSidePx / longestSide));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Canvas 2D context unavailable.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: context,
      viewport,
      canvas,
    }).promise;

    page.cleanup();

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Failed to encode PNG certificate."))),
        "image/png"
      );
    });
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    void loadingTask.destroy();
  }
}

export async function renderCertificatePngBytes(
  templateBytes: Uint8Array,
  fields: CertificateField[],
  data: Record<string, string>,
  customFonts?: FontBytesMap
): Promise<Uint8Array> {
  const filledPdf = await renderCertificatePdf(templateBytes, fields, data, customFonts);
  return renderPdfBytesToPngBytes(filledPdf);
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
