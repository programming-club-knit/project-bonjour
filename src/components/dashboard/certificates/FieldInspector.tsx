"use client";

import { useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  MoveHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import Dropdown from "@/components/ui/dropdown";
import {
  STANDARD_FONTS,
  type CertificateCustomFont,
  type CertificateField,
  type TextAlign,
  type TextTransform,
} from "@/lib/certificates/types";

const COLOR_SWATCHES = [
  "#111827",
  "#000000",
  "#FFFFFF",
  "#92400E",
  "#1E3A8A",
  "#166534",
  "#991B1B",
  "#581C87",
];

interface FieldInspectorProps {
  field: CertificateField | null;
  pageWidth: number;
  pageHeight: number;
  customFonts: CertificateCustomFont[];
  onChange: (patch: Partial<CertificateField>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onUploadFont: (file: File) => Promise<void>;
  onRemoveFont: (fontKey: string) => Promise<void>;
}

export default function FieldInspector({
  field,
  pageWidth,
  pageHeight,
  customFonts,
  onChange,
  onDuplicate,
  onDelete,
  onUploadFont,
  onRemoveFont,
}: FieldInspectorProps) {
  const fontInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFont, setUploadingFont] = useState(false);

  const fontOptions = [
    ...STANDARD_FONTS.map((f) => ({ value: f.value, label: f.label })),
    ...customFonts.map((f) => ({
      value: `custom:${f.key}`,
      label: `${f.name} (Custom)`,
    })),
  ];

  const handleFontFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingFont(true);
    try {
      await onUploadFont(file);
    } finally {
      setUploadingFont(false);
    }
  };

  if (!field) {
    return (
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#111113] p-4">
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
            Field Inspector
          </h3>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-xs text-neutral-400 space-y-2 leading-relaxed">
            <p className="font-medium text-neutral-200">How to design</p>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-neutral-400">
              <li>Click any field on the left to add it to your PDF.</li>
              <li>Drag fields on the canvas; center snap guides appear automatically.</li>
              <li>Drag the left/right box handles to set max width for centering or auto-fit.</li>
              <li>Use arrow keys (<kbd className="rounded bg-white/10 px-1">Shift+Arrow</kbd> for 10pt) to nudge.</li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/[0.08] pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400">
              Custom Fonts (.ttf / .otf)
            </span>
            <button
              type="button"
              onClick={() => fontInputRef.current?.click()}
              disabled={uploadingFont}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-neutral-200 hover:bg-white/10 cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-3 w-3" />
              <span>{uploadingFont ? "Uploading…" : "Upload Font"}</span>
            </button>
          </div>
          <input
            ref={fontInputRef}
            type="file"
            accept=".ttf,.otf"
            onChange={handleFontFile}
            className="hidden"
          />
          {customFonts.length > 0 && (
            <div className="space-y-1">
              {customFonts.map((f) => (
                <div
                  key={f.key}
                  className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="truncate text-neutral-200">{f.name}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveFont(f.key)}
                    className="text-neutral-500 hover:text-red-400 cursor-pointer"
                    aria-label={`Remove ${f.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#111113] p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
          Inspector
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate field"
            aria-label="Duplicate field"
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete field"
            aria-label="Delete field"
            className="rounded-lg border border-red-500/20 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Label & Template */}
      <div className="space-y-2.5">
        <div>
          <label className="block text-[11px] font-medium text-neutral-400 mb-1">
            Label
          </label>
          <input
            type="text"
            value={field.label}
            onChange={(e) => onChange({ label: e.target.value })}
            className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-neutral-400 mb-1">
            Text / Placeholders
          </label>
          <textarea
            rows={2}
            value={field.template}
            onChange={(e) => onChange({ template: e.target.value })}
            placeholder="{{name}}"
            className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 font-mono text-xs text-white focus:border-white/30 focus:outline-none resize-none"
          />
          <p className="mt-1 text-[10px] text-neutral-500">
            Combine tokens like <code className="text-neutral-300">{"{{branch}}"}</code> ·{" "}
            <code className="text-neutral-300">{"{{rollNo}}"}</code>
          </p>
        </div>
      </div>

      {/* Typography */}
      <div className="border-t border-white/[0.08] pt-3 space-y-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-medium text-neutral-400">
              Font Family
            </label>
            <button
              type="button"
              onClick={() => fontInputRef.current?.click()}
              disabled={uploadingFont}
              className="inline-flex items-center gap-1 text-[10px] font-medium text-lime-300 hover:text-lime-200 cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-3 w-3" />
              <span>{uploadingFont ? "Uploading…" : "+ Custom TTF/OTF"}</span>
            </button>
            <input
              ref={fontInputRef}
              type="file"
              accept=".ttf,.otf"
              onChange={handleFontFile}
              className="hidden"
            />
          </div>
          <Dropdown
            size="sm"
            value={field.fontFamily}
            onChange={(fontFamily) => onChange({ fontFamily })}
            options={fontOptions}
            aria-label="Font family"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Size (pt)
            </label>
            <input
              type="number"
              min={6}
              max={160}
              value={Math.round(field.fontSize)}
              onChange={(e) =>
                onChange({ fontSize: Math.max(6, Math.min(160, Number(e.target.value) || 12)) })
              }
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3 py-1.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Opacity ({Math.round(field.opacity * 100)}%)
            </label>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={field.opacity}
              onChange={(e) => onChange({ opacity: Number(e.target.value) })}
              className="mt-2 w-full accent-lime-400 cursor-pointer"
            />
          </div>
        </div>

        {/* Color */}
        <div>
          <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Color
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={field.color}
              onChange={(e) => onChange({ color: e.target.value })}
              aria-label="Text color"
              className="h-8 w-10 shrink-0 rounded-lg border border-white/15 bg-transparent p-0.5 cursor-pointer"
            />
            <input
              // Typed freely, but only a complete colour like #1a2b3c is applied.
              key={`${field.id}-${field.color}`}
              type="text"
              defaultValue={field.color}
              onChange={(e) => {
                if (/^#[0-9a-f]{6}$/i.test(e.target.value.trim())) onChange({ color: e.target.value.trim() });
              }}
              onBlur={(e) => {
                e.target.value = field.color;
              }}
              aria-label="Text color code"
              className="w-24 rounded-lg border border-white/10 bg-[#18181b] px-2.5 py-1.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1">
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onChange({ color: c })}
                  aria-label={`Color ${c}`}
                  className={`h-4 w-4 rounded-full border cursor-pointer ${
                    field.color.toLowerCase() === c.toLowerCase()
                      ? "border-lime-400 scale-110"
                      : "border-white/25"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Alignment & Case */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Align
            </label>
            <div className="grid grid-cols-3 rounded-xl border border-white/10 bg-[#18181b] p-0.5">
              {(
                [
                  { id: "left", icon: AlignLeft },
                  { id: "center", icon: AlignCenter },
                  { id: "right", icon: AlignRight },
                ] as { id: TextAlign; icon: typeof AlignLeft }[]
              ).map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChange({ align: id })}
                  aria-label={`Align ${id}`}
                  className={`flex items-center justify-center rounded-lg py-1.5 transition-colors cursor-pointer ${
                    field.align === id
                      ? "bg-white/15 text-white"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Text Case
            </label>
            <Dropdown
              size="sm"
              value={field.transform}
              onChange={(transform) => onChange({ transform: transform as TextTransform })}
              options={[
                { value: "none", label: "As-is" },
                { value: "uppercase", label: "UPPER" },
                { value: "titlecase", label: "Title Case" },
                { value: "lowercase", label: "lower" },
              ]}
              aria-label="Text transform"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs text-neutral-300 cursor-pointer">
          <span>Auto-fit long names inside box</span>
          <input
            type="checkbox"
            checked={field.autoFit}
            onChange={(e) => onChange({ autoFit: e.target.checked })}
            className="h-4 w-4 accent-lime-400 cursor-pointer"
          />
        </label>
      </div>

      {/* Geometry */}
      <div className="border-t border-white/[0.08] pt-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-neutral-400">
            Position &amp; Box Width (pt)
          </span>
          <button
            type="button"
            onClick={() =>
              onChange({
                x: Math.round((pageWidth - field.width) / 2),
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium text-neutral-200 hover:bg-white/10 cursor-pointer"
          >
            <MoveHorizontal className="h-3 w-3" />
            <span>Center X</span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[10px] text-neutral-500 mb-0.5">X</label>
            <input
              type="number"
              value={Math.round(field.x)}
              onChange={(e) => onChange({ x: Number(e.target.value) || 0 })}
              className="w-full rounded-lg border border-white/10 bg-[#18181b] px-2 py-1 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-neutral-500 mb-0.5">Y</label>
            <input
              type="number"
              value={Math.round(field.y)}
              onChange={(e) =>
                onChange({
                  y: Math.max(0, Math.min(pageHeight - 10, Number(e.target.value) || 0)),
                })
              }
              className="w-full rounded-lg border border-white/10 bg-[#18181b] px-2 py-1 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-neutral-500 mb-0.5">Width</label>
            <input
              type="number"
              min={30}
              max={pageWidth}
              value={Math.round(field.width)}
              onChange={(e) =>
                onChange({
                  width: Math.max(30, Math.min(pageWidth, Number(e.target.value) || 100)),
                })
              }
              className="w-full rounded-lg border border-white/10 bg-[#18181b] px-2 py-1 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
