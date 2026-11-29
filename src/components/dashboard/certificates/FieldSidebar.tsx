"use client";

import {
  Eye,
  EyeOff,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Unlock,
} from "lucide-react";
import {
  BUILTIN_FIELD_PRESETS,
  type CertificateField,
  type FieldTokenPreset,
} from "@/lib/certificates/types";

interface FieldSidebarProps {
  fields: CertificateField[];
  selectedFieldId: string | null;
  customFieldKeys: { key: string; label: string }[];
  onAddField: (preset: FieldTokenPreset) => void;
  onAddStarterPack: () => void;
  onSelectField: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onDeleteField: (id: string) => void;
}

export default function FieldSidebar({
  fields,
  selectedFieldId,
  customFieldKeys,
  onAddField,
  onAddStarterPack,
  onSelectField,
  onToggleHidden,
  onToggleLocked,
  onDeleteField,
}: FieldSidebarProps) {
  const participantPresets = BUILTIN_FIELD_PRESETS.filter(
    (p) => p.group === "participant"
  );
  const eventPresets = BUILTIN_FIELD_PRESETS.filter((p) => p.group === "event");

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#111113] p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
            Fields &amp; Tokens
          </h3>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Click to place on PDF
          </p>
        </div>
        <button
          type="button"
          onClick={onAddStarterPack}
          title="Place Name, Event Title & Certificate ID"
          className="inline-flex items-center gap-1 rounded-lg border border-lime-400/30 bg-lime-400/10 px-2.5 py-1 text-[11px] font-medium text-lime-300 transition-colors hover:bg-lime-400/20 cursor-pointer"
        >
          <Sparkles className="h-3 w-3" />
          <span>Auto-Place</span>
        </button>
      </div>

      {/* Participant Fields */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
          Participant Details
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {participantPresets.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => onAddField(preset)}
              className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left text-[11px] font-medium text-neutral-200 transition-colors hover:border-white/25 hover:bg-white/[0.07] cursor-pointer"
            >
              <span className="truncate">{preset.label}</span>
              <Plus className="h-3 w-3 shrink-0 text-neutral-400" />
            </button>
          ))}
        </div>
      </div>

      {/* Event & Metadata Fields */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
          Event &amp; Certificate
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {eventPresets.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => onAddField(preset)}
              className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left text-[11px] font-medium text-neutral-200 transition-colors hover:border-white/25 hover:bg-white/[0.07] cursor-pointer"
            >
              <span className="truncate">{preset.label}</span>
              <Plus className="h-3 w-3 shrink-0 text-neutral-400" />
            </button>
          ))}
        </div>
      </div>

      {/* Custom Event Form / CSV Keys */}
      {customFieldKeys.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
            Form &amp; CSV Columns
          </p>
          <div className="flex flex-wrap gap-1.5">
            {customFieldKeys.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  onAddField({
                    key: item.key,
                    label: item.label,
                    template: `{{${item.key}}}`,
                    sample: item.label,
                    group: "custom",
                    defaultSize: 15,
                    defaultFont: "Helvetica",
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-neutral-300 transition-colors hover:border-white/25 hover:bg-white/[0.07] cursor-pointer"
              >
                <span className="truncate max-w-[140px]">{item.label}</span>
                <Plus className="h-3 w-3 text-neutral-400" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Custom Static / Combined Text */}
      <button
        type="button"
        onClick={() =>
          onAddField({
            key: "customText",
            label: "Custom Text",
            template: "Presented for participating in {{eventTitle}}",
            sample: "Presented for participating in HackFest '26",
            group: "custom",
            defaultSize: 16,
            defaultFont: "Helvetica",
          })
        }
        className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-3 py-2 text-xs font-medium text-neutral-300 transition-colors hover:border-white/30 hover:bg-white/[0.05] cursor-pointer"
      >
        <Type className="h-3.5 w-3.5" />
        <span>Add Custom Text / Combo</span>
      </button>

      {/* Placed Layers */}
      <div className="border-t border-white/[0.08] pt-3 space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
            Layers ({fields.length})
          </p>
        </div>

        {fields.length === 0 ? (
          <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-4 text-center text-[11px] text-neutral-500">
            No fields placed yet. Click any token above to add it to your PDF.
          </p>
        ) : (
          <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {fields.map((f) => {
              const selected = f.id === selectedFieldId;
              return (
                <div
                  key={f.id}
                  onClick={() => onSelectField(f.id)}
                  className={`group flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors cursor-pointer ${
                    selected
                      ? "border-lime-400/40 bg-lime-400/10 text-white"
                      : "border-white/[0.06] bg-white/[0.02] text-neutral-300 hover:border-white/15 hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className={`truncate font-medium ${f.hidden ? "opacity-40 line-through" : ""}`}>
                      {f.label}
                    </p>
                    <p className="truncate font-mono text-[10px] text-neutral-500">
                      {f.template}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleHidden(f.id)}
                      title={f.hidden ? "Show field" : "Hide field"}
                      aria-label={f.hidden ? "Show field" : "Hide field"}
                      className="rounded-md p-1 text-neutral-500 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      {f.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLocked(f.id)}
                      title={f.locked ? "Unlock field" : "Lock field"}
                      aria-label={f.locked ? "Unlock field" : "Lock field"}
                      className="rounded-md p-1 text-neutral-500 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      {f.locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteField(f.id)}
                      title="Delete field"
                      aria-label="Delete field"
                      className="rounded-md p-1 text-neutral-500 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
