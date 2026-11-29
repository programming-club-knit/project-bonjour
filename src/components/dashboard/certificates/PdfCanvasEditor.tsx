"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSearch,
  Loader2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  STANDARD_FONTS,
  applyTextTransform,
  interpolateTemplate,
  type CertificateCustomFont,
  type CertificateField,
} from "@/lib/certificates/types";
import { renderPdfFirstPagePreview } from "@/lib/certificates/pdf-preview";

interface PdfCanvasEditorProps {
  pdfBytes: Uint8Array;
  pageWidth: number;
  pageHeight: number;
  fields: CertificateField[];
  selectedFieldId: string | null;
  customFonts: CertificateCustomFont[];
  fontBytesMap: Record<string, Uint8Array>;
  previewRows: { label: string; data: Record<string, string> }[];
  onSelectField: (id: string | null) => void;
  onUpdateField: (id: string, patch: Partial<CertificateField>) => void;
  onDeleteField: (id: string) => void;
  onInspectRealPdf: (previewIndex: number) => void;
  inspectingPdf: boolean;
}

type DragState =
  | {
      mode: "move";
      fieldId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      width: number;
    }
  | {
      mode: "resize-left" | "resize-right";
      fieldId: string;
      startClientX: number;
      origX: number;
      origWidth: number;
    };

let cachedMeasureCtx: CanvasRenderingContext2D | null = null;

function computeAutoFitPreviewSize(
  text: string,
  fontSize: number,
  maxWidth: number,
  cssFont: string
): number {
  if (typeof document === "undefined" || maxWidth <= 0) return fontSize;
  if (!cachedMeasureCtx) {
    cachedMeasureCtx = document.createElement("canvas").getContext("2d");
  }
  if (!cachedMeasureCtx) return fontSize;
  cachedMeasureCtx.font = cssFont;
  const lines = text.split(/\r?\n/);
  const widest = Math.max(
    ...lines.map((line) => cachedMeasureCtx!.measureText(line).width),
    0
  );
  if (widest > maxWidth) {
    return Math.max(6, fontSize * (maxWidth / widest) * 0.98);
  }
  return fontSize;
}

export default function PdfCanvasEditor({
  pdfBytes,
  pageWidth,
  pageHeight,
  fields,
  selectedFieldId,
  customFonts,
  fontBytesMap,
  previewRows,
  onSelectField,
  onUpdateField,
  onDeleteField,
  onInspectRealPdf,
  inspectingPdf,
}: PdfCanvasEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState(0.85);
  const [rendered, setRendered] = useState<{
    forBytes: Uint8Array | null;
    url: string | null;
    error: string | null;
  }>({ forBytes: null, url: null, error: null });
  const [liveMode, setLiveMode] = useState(true);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ xCenter: boolean; yCenter: boolean }>({
    xCenter: false,
    yCenter: false,
  });

  const safePreviewIndex = previewRows.length
    ? Math.min(previewIndex, previewRows.length - 1)
    : 0;
  const activePreview = previewRows[safePreviewIndex] ?? {
    label: "Sample Participant",
    data: { name: "Aarav Sharma", eventTitle: "PTSC Event" },
  };

  // Fit the PDF nicely into the available container width when first loaded or on click.
  const fitToWidth = useCallback(() => {
    const el = containerRef.current;
    if (!el || pageWidth <= 0) return;
    const available = Math.max(320, el.clientWidth - 48);
    const nextZoom = Math.min(1.4, Math.max(0.35, available / pageWidth));
    setZoom(Math.round(nextZoom * 100) / 100);
  }, [pageWidth]);

  useEffect(() => {
    fitToWidth();
  }, [fitToWidth]);

  // Register custom TTF/OTF fonts with the browser FontFace API so the studio
  // preview matches the PDF generator font-for-font.
  useEffect(() => {
    let cancelled = false;
    const loadedFaces: FontFace[] = [];

    async function loadBrowserFonts() {
      for (const cf of customFonts) {
        const bytes = fontBytesMap[cf.key];
        if (!bytes) continue;
        try {
          const copy = bytes.slice().buffer;
          const face = new FontFace(`cert-custom-${cf.key}`, copy);
          const loaded = await face.load();
          if (cancelled) return;
          document.fonts.add(loaded);
          loadedFaces.push(loaded);
        } catch {
          // Ignore malformed font preview; server/pdf-lib handles validation.
        }
      }
    }

    loadBrowserFonts();
    return () => {
      cancelled = true;
      for (const face of loadedFaces) {
        document.fonts.delete(face);
      }
    };
  }, [customFonts, fontBytesMap]);

  const renderingPdf = Boolean(pdfBytes.byteLength) && rendered.forBytes !== pdfBytes;
  const previewUrl = rendered.forBytes === pdfBytes ? rendered.url : null;
  const pdfError = rendered.forBytes === pdfBytes ? rendered.error : null;

  // Render page 1 once per pdfBytes instance into a cached WebP Blob URL.
  useEffect(() => {
    if (!pdfBytes.byteLength) return;
    let cancelled = false;

    renderPdfFirstPagePreview(pdfBytes)
      .then((url) => {
        if (!cancelled) {
          setRendered({ forBytes: pdfBytes, url, error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRendered({
            forBytes: pdfBytes,
            url: null,
            error:
              err instanceof Error ? err.message : "Could not render the PDF template.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pdfBytes]);

  // Pointer drag / resize handling
  useEffect(() => {
    if (!dragState) return;

    const onPointerMove = (e: PointerEvent) => {
      const dxPts = (e.clientX - dragState.startClientX) / zoom;

      if (dragState.mode === "move") {
        const dyPts = (e.clientY - dragState.startClientY) / zoom;
        let nextX = dragState.origX + dxPts;
        let nextY = dragState.origY + dyPts;

        // Snap horizontally to page center
        const boxCenterX = nextX + dragState.width / 2;
        const pageCenterX = pageWidth / 2;
        const snapX = Math.abs(boxCenterX - pageCenterX) < 6;
        if (snapX) {
          nextX = pageCenterX - dragState.width / 2;
        }

        // Snap vertically to page center
        const pageCenterY = pageHeight / 2;
        const snapY = Math.abs(nextY - pageCenterY) < 6;
        if (snapY) {
          nextY = pageCenterY;
        }

        setSnapGuides({ xCenter: snapX, yCenter: snapY });
        onUpdateField(dragState.fieldId, {
          x: Math.round(Math.max(-100, Math.min(pageWidth - 20, nextX)) * 10) / 10,
          y: Math.round(Math.max(0, Math.min(pageHeight - 10, nextY)) * 10) / 10,
        });
      } else if (dragState.mode === "resize-right") {
        const nextWidth = Math.max(40, Math.min(pageWidth - dragState.origX, dragState.origWidth + dxPts));
        onUpdateField(dragState.fieldId, { width: Math.round(nextWidth) });
      } else if (dragState.mode === "resize-left") {
        const maxShift = dragState.origWidth - 40;
        const shift = Math.max(-dragState.origX, Math.min(maxShift, dxPts));
        onUpdateField(dragState.fieldId, {
          x: Math.round(dragState.origX + shift),
          width: Math.round(dragState.origWidth - shift),
        });
      }
    };

    const onPointerUp = () => {
      setDragState(null);
      setSnapGuides({ xCenter: false, yCenter: false });
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [dragState, zoom, pageWidth, pageHeight, onUpdateField]);

  // Keyboard arrow nudging & Delete shortcut
  useEffect(() => {
    if (!selectedFieldId) return;
    const field = fields.find((f) => f.id === selectedFieldId);
    if (!field || field.locked) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const step = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onUpdateField(field.id, { x: Math.round((field.x - step) * 10) / 10 });
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onUpdateField(field.id, { x: Math.round((field.x + step) * 10) / 10 });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onUpdateField(field.id, { y: Math.round(Math.max(0, field.y - step) * 10) / 10 });
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        onUpdateField(field.id, {
          y: Math.round(Math.min(pageHeight - 10, field.y + step) * 10) / 10,
        });
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        onDeleteField(field.id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedFieldId, fields, pageHeight, onUpdateField, onDeleteField]);

  const resolveCssFont = (fontFamily: string) => {
    if (fontFamily.startsWith("custom:")) {
      const key = fontFamily.slice("custom:".length);
      return {
        cssFamily: `'cert-custom-${key}', sans-serif`,
        cssWeight: 400,
        cssStyle: "normal" as const,
      };
    }
    const std = STANDARD_FONTS.find((f) => f.value === fontFamily) ?? STANDARD_FONTS[1];
    return std;
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Canvas Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#111113] px-3.5 py-2.5">
        {/* Live Data vs Placeholders + Participant Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white/[0.04] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setLiveMode(true)}
              className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                liveMode ? "bg-white/15 text-white" : "text-neutral-400 hover:text-white"
              }`}
            >
              Live Data
            </button>
            <button
              type="button"
              onClick={() => setLiveMode(false)}
              className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                !liveMode ? "bg-white/15 text-white" : "text-neutral-400 hover:text-white"
              }`}
            >
              Placeholders
            </button>
          </div>

          {liveMode && previewRows.length > 0 && (
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-neutral-300">
              <button
                type="button"
                onClick={() =>
                  setPreviewIndex((i) => (i - 1 + previewRows.length) % previewRows.length)
                }
                aria-label="Previous participant preview"
                className="rounded p-0.5 text-neutral-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="max-w-[170px] truncate px-1 font-medium">
                {safePreviewIndex + 1}/{previewRows.length}: {activePreview.label}
              </span>
              <button
                type="button"
                onClick={() => setPreviewIndex((i) => (i + 1) % previewRows.length)}
                aria-label="Next participant preview"
                className="rounded p-0.5 text-neutral-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Zoom + Inspect Real PDF */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] px-1.5 py-1 text-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.3, Math.round((z - 0.1) * 100) / 100))}
              aria-label="Zoom out"
              className="rounded p-1 text-neutral-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={fitToWidth}
              title="Fit to screen"
              className="min-w-[44px] px-1 font-mono text-[11px] text-neutral-200 hover:text-white cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 100) / 100))}
              aria-label="Zoom in"
              className="rounded p-1 text-neutral-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onInspectRealPdf(safePreviewIndex)}
            disabled={inspectingPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15 cursor-pointer disabled:opacity-50"
          >
            {inspectingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSearch className="h-3.5 w-3.5" />
            )}
            <span>Inspect Real PDF</span>
          </button>
        </div>
      </div>

      {/* Interactive PDF Viewport */}
      <div
        ref={containerRef}
        onClick={() => onSelectField(null)}
        className="relative flex min-h-[420px] items-start justify-center overflow-auto rounded-2xl border border-white/10 bg-[#0b0b0d] p-6"
      >
        <div
          className="relative shrink-0 shadow-[0_24px_60px_rgba(0,0,0,0.75)] ring-1 ring-white/15 select-none"
          style={{
            width: `${pageWidth * zoom}px`,
            height: `${pageHeight * zoom}px`,
          }}
        >
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Certificate PDF template preview"
              draggable={false}
              decoding="sync"
              className="block h-full w-full bg-white object-fill"
            />
          ) : (
            <div className="h-full w-full bg-neutral-900" />
          )}

          {renderingPdf && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-[1px] text-xs text-neutral-200 gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Rendering PDF template…</span>
            </div>
          )}

          {pdfError && (
            <div className="absolute inset-0 flex items-center justify-center bg-red-950/80 p-6 text-center text-xs text-red-200">
              {pdfError}
            </div>
          )}

          {/* Snap Guides */}
          {snapGuides.xCenter && (
            <div
              className="pointer-events-none absolute inset-y-0 left-1/2 w-px border-l border-dashed border-lime-400/90"
            />
          )}
          {snapGuides.yCenter && (
            <div
              className="pointer-events-none absolute inset-x-0 top-1/2 h-px border-t border-dashed border-lime-400/90"
            />
          )}

          {/* Draggable Field Overlays */}
          {fields.map((field) => {
            if (field.hidden) return null;
            const isSelected = field.id === selectedFieldId;
            const font = resolveCssFont(field.fontFamily);
            const rawText = liveMode
              ? interpolateTemplate(field.template, activePreview.data) || field.template
              : field.template;
            const displayText = applyTextTransform(rawText, field.transform) || " ";

            const previewSizePt = field.autoFit
              ? computeAutoFitPreviewSize(
                  displayText,
                  field.fontSize,
                  field.width,
                  `${font.cssStyle} ${font.cssWeight} ${field.fontSize}px ${font.cssFamily}`
                )
              : field.fontSize;

            return (
              <div
                key={field.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectField(field.id);
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectField(field.id);
                  if (field.locked) return;
                  setDragState({
                    mode: "move",
                    fieldId: field.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: field.x,
                    origY: field.y,
                    width: field.width,
                  });
                }}
                style={{
                  left: `${field.x * zoom}px`,
                  top: `${field.y * zoom}px`,
                  width: `${field.width * zoom}px`,
                  fontSize: `${previewSizePt * zoom}px`,
                  lineHeight: 1.15,
                  fontFamily: font.cssFamily,
                  fontWeight: font.cssWeight,
                  fontStyle: font.cssStyle,
                  color: field.color,
                  opacity: field.opacity,
                  textAlign: field.align,
                }}
                className={`group absolute whitespace-pre-wrap break-words transition-shadow ${
                  field.locked ? "cursor-default" : "cursor-move"
                } ${
                  isSelected
                    ? "ring-2 ring-lime-400 bg-lime-400/10"
                    : "ring-1 ring-transparent hover:ring-lime-400/50 hover:bg-lime-400/5"
                }`}
              >
                {displayText}

                {isSelected && !field.locked && (
                  <>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          mode: "resize-left",
                          fieldId: field.id,
                          startClientX: e.clientX,
                          origX: field.x,
                          origWidth: field.width,
                        });
                      }}
                      title="Drag to resize width"
                      className="absolute -left-1.5 top-1/2 h-4 w-2.5 -translate-y-1/2 cursor-ew-resize rounded-sm bg-lime-400 shadow"
                    />
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          mode: "resize-right",
                          fieldId: field.id,
                          startClientX: e.clientX,
                          origX: field.x,
                          origWidth: field.width,
                        });
                      }}
                      title="Drag to resize width"
                      className="absolute -right-1.5 top-1/2 h-4 w-2.5 -translate-y-1/2 cursor-ew-resize rounded-sm bg-lime-400 shadow"
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-neutral-500">
        <span>
          Page size: {Math.round(pageWidth)} × {Math.round(pageHeight)} pt
        </span>
        <span className="inline-flex items-center gap-1">
          <Eye className="h-3 w-3" />
          Use <strong className="text-neutral-300">Inspect Real PDF</strong> to verify exact PDF font metrics before bulk export.
        </span>
      </div>
    </div>
  );
}
