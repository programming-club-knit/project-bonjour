"use client";

import { useEffect, useMemo } from "react";
import { Download, X } from "lucide-react";

interface PdfPreviewModalProps {
  pdfBytes: Uint8Array | null;
  title: string;
  fileName: string;
  onClose: () => void;
}

export default function PdfPreviewModal({
  pdfBytes,
  title,
  fileName,
  onClose,
}: PdfPreviewModalProps) {
  const url = useMemo(() => {
    if (!pdfBytes) return null;
    const copy = new Uint8Array(pdfBytes.byteLength);
    copy.set(pdfBytes);
    return URL.createObjectURL(new Blob([copy], { type: "application/pdf" }));
  }, [pdfBytes]);

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  useEffect(() => {
    if (!pdfBytes) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pdfBytes, onClose]);

  if (!pdfBytes || !url) return null;

  const handleDownload = () => {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#111114] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-white">{title}</h3>
            <p className="text-[11px] text-neutral-400">
              Rendered with the actual PDF generator engine
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-neutral-200 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-neutral-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#18181b] p-3">
          <iframe
            src={url}
            title={title}
            className="h-full w-full rounded-xl border border-white/10 bg-neutral-900"
          />
        </div>
      </div>
    </div>
  );
}
