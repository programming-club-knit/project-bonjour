"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Check,
  FileUp,
  Loader2,
  Save,
  Trash2,
  UploadCloud,
} from "lucide-react";
import EventSelect from "@/components/dashboard/EventSelect";
import PillTabs from "@/components/dashboard/PillTabs";
import { ErrorBanner, LoadingBlock } from "@/components/dashboard/ListStates";
import Dropdown from "@/components/ui/dropdown";
import { useAdminDashboard } from "@/context/AdminDashboardContext";
import { api, detailedErrorMessage, errorMessage } from "@/lib/api-client";
import { renderPdfFirstPagePreview, warmPdfPreview } from "@/lib/certificates/pdf-preview";
import { renderCertificatePdf } from "@/lib/certificates/render";
import {
  DEFAULT_EMAIL_BODY,
  DEFAULT_EMAIL_SUBJECT,
  participantDataMap,
  sanitizeFilename,
  type CertificateField,
  type CertificateParticipant,
  type CertificateTemplateSummary,
  type FieldTokenPreset,
} from "@/lib/certificates/types";
import type { AdminEventSummary } from "@/lib/types/admin";
import FieldInspector from "./FieldInspector";
import FieldSidebar from "./FieldSidebar";
import MailCertificatesPanel from "./MailCertificatesPanel";
import ParticipantsGeneratePanel from "./ParticipantsGeneratePanel";
import PdfCanvasEditor from "./PdfCanvasEditor";
import PdfPreviewModal from "./PdfPreviewModal";

type StudioStep = "Design Studio" | "Participants & Download" | "Mail Certificates";

interface ParticipantsResponse {
  eventMeta: { id: string; title: string; date: string; venue: string };
  participants: CertificateParticipant[];
  customFieldKeys: { key: string; label: string }[];
}

interface CertificateStudioProps {
  events: AdminEventSummary[];
  eventId: string;
  onChangeEvent: (id: string) => void;
}

const ISSUE_DATE_FMT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export default function CertificateStudio({
  events,
  eventId,
  onChangeEvent,
}: CertificateStudioProps) {
  const { currentUser } = useAdminDashboard();
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const localPdfCacheRef = useRef<Map<string, Uint8Array>>(new Map());

  useEffect(() => {
    warmPdfPreview();
  }, []);

  const [step, setStep] = useState<StudioStep>("Design Studio");
  const [templates, setTemplates] = useState<CertificateTemplateSummary[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [loadingTemplates, setLoadingTemplates] = useState(true);

  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [fontBytesMap, setFontBytesMap] = useState<Record<string, Uint8Array>>({});

  const [templateName, setTemplateName] = useState("");
  const [fields, setFields] = useState<CertificateField[]>([]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [emailSubject, setEmailSubject] = useState(DEFAULT_EMAIL_SUBJECT);
  const [emailBody, setEmailBody] = useState(DEFAULT_EMAIL_BODY);
  const [dirty, setDirty] = useState(false);

  const [participants, setParticipants] = useState<CertificateParticipant[]>([]);
  const [customParticipants, setCustomParticipants] = useState<CertificateParticipant[]>([]);
  const [customFieldKeys, setCustomFieldKeys] = useState<{ key: string; label: string }[]>([]);
  const [eventMeta, setEventMeta] = useState<{
    id: string;
    title: string;
    date: string;
    venue: string;
    issueDate: string;
  }>({
    id: eventId,
    title: events.find((e) => e.id === eventId)?.title ?? "Event",
    date: "",
    venue: "",
    issueDate: ISSUE_DATE_FMT.format(new Date()),
  });
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<Set<string>>(new Set());

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOverUpload, setDragOverUpload] = useState(false);

  const [previewModal, setPreviewModal] = useState<{
    bytes: Uint8Array;
    title: string;
    fileName: string;
  } | null>(null);
  const [inspectingPdf, setInspectingPdf] = useState(false);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId]
  );

  const applyTemplateSelection = useCallback((tpl: CertificateTemplateSummary | null) => {
    if (!tpl) {
      setSelectedTemplateId("");
      setPdfBytes(null);
      setFontBytesMap({});
      setFields([]);
      setSelectedFieldId(null);
      setTemplateName("");
      setEmailSubject(DEFAULT_EMAIL_SUBJECT);
      setEmailBody(DEFAULT_EMAIL_BODY);
      setDirty(false);
      setLoadingPdf(false);
      return;
    }
    setSelectedTemplateId(tpl.id);
    setTemplateName(tpl.name);
    setFields(tpl.fields);
    setSelectedFieldId(tpl.fields[0]?.id ?? null);
    setEmailSubject(tpl.emailSubject || DEFAULT_EMAIL_SUBJECT);
    setEmailBody(tpl.emailBody || DEFAULT_EMAIL_BODY);
    setDirty(false);
    const cachedBytes = localPdfCacheRef.current.get(tpl.id) ?? null;
    setPdfBytes(cachedBytes);
    setLoadingPdf(!cachedBytes);
  }, []);

  // After mailing: marks who got theirs, and keeps the current selection. People added by
  // hand or CSV aren't in the database, so they're marked here.
  const handleMailed = useCallback(async (sentIds: string[]) => {
    const sent = new Set(sentIds);
    const mailedAt = new Date().toISOString();
    setCustomParticipants((prev) =>
      prev.map((p) => (sent.has(p.id) ? { ...p, alreadyMailed: true, mailedAt } : p))
    );
    if (!eventId) return;
    try {
      const res = await api<ParticipantsResponse>(
        `/api/admin/certificates/participants?eventId=${eventId}`
      );
      setParticipants(res.participants);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [eventId]);

  // Load event participants & discovered custom form keys whenever eventId changes.
  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    api<ParticipantsResponse>(`/api/admin/certificates/participants?eventId=${eventId}`)
      .then((res) => {
        if (cancelled) return;
        setParticipants(res.participants);
        setCustomFieldKeys(res.customFieldKeys);
        setEventMeta({
          ...res.eventMeta,
          issueDate: ISSUE_DATE_FMT.format(new Date()),
        });
        const attended = res.participants.filter((p) => p.attended);
        const initial = attended.length > 0 ? attended : res.participants;
        setSelectedParticipantIds(new Set(initial.map((p) => p.id)));
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  // Load saved templates for this event (and global reusable templates).
  useEffect(() => {
    let cancelled = false;
    const query = eventId ? `?eventId=${eventId}` : "";
    api<{ templates: CertificateTemplateSummary[] }>(
      `/api/admin/certificates/templates${query}`
    )
      .then((res) => {
        if (cancelled) return;
        setTemplates(res.templates);
        const next = res.templates[0] ?? null;
        applyTemplateSelection(next);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoadingTemplates(false);
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, applyTemplateSelection]);

  // Fetch binary PDF + custom fonts whenever the selected template ID changes.
  const activeTemplateId = activeTemplate?.id ?? "";
  const activeTemplateFonts = activeTemplate?.customFonts ?? [];
  const activeFontKeysSignature = activeTemplateFonts.map((f) => f.key).join(",");

  useEffect(() => {
    if (!activeTemplateId) return;
    let cancelled = false;
    const fontKeys = activeFontKeysSignature ? activeFontKeysSignature.split(",") : [];

    async function fetchAssets() {
      try {
        let bytes = localPdfCacheRef.current.get(activeTemplateId);
        if (!bytes) {
          const pdfRes = await fetch(
            `/api/admin/certificates/templates/${activeTemplateId}/file`,
            { cache: "no-store" }
          );
          if (!pdfRes.ok) throw new Error("Couldn't download the template PDF.");
          bytes = new Uint8Array(await pdfRes.arrayBuffer());
          localPdfCacheRef.current.set(activeTemplateId, bytes);
        }
        if (cancelled) return;
        void renderPdfFirstPagePreview(bytes).catch(() => null);
        setPdfBytes(bytes);

        const nextFonts: Record<string, Uint8Array> = {};
        await Promise.all(
          fontKeys.map(async (key) => {
            const res = await fetch(
              `/api/admin/certificates/templates/${activeTemplateId}/fonts/${encodeURIComponent(key)}`
            );
            if (res.ok) {
              nextFonts[key] = new Uint8Array(await res.arrayBuffer());
            }
          })
        );
        if (!cancelled) setFontBytesMap(nextFonts);
      } catch (e) {
        if (!cancelled) setError(errorMessage(e));
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    }

    fetchAssets();
    return () => {
      cancelled = true;
    };
  }, [activeTemplateId, activeFontKeysSignature]);

  /** Unsaved layout changes would be lost by what comes next: ask first. */
  const okToLeave = () =>
    !dirty || window.confirm("This template has unsaved changes. Leave without saving them?");

  // The same warning when closing or reloading the tab.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const handleUploadNewPdf = async (file: File) => {
    if (!okToLeave()) return;
    setError(null);
    setUploading(true);
    try {
      const localBytes = new Uint8Array(await file.arrayBuffer());
      void renderPdfFirstPagePreview(localBytes).catch(() => null);

      const form = new FormData();
      form.append("file", file);
      if (eventId) form.append("eventId", eventId);

      const res = await fetch("/api/admin/certificates/templates", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.template) {
        throw new Error(data?.message ?? "Could not upload PDF template.");
      }

      const created = data.template as CertificateTemplateSummary;
      localPdfCacheRef.current.set(created.id, localBytes);
      setTemplates((prev) => [created, ...prev]);
      applyTemplateSelection(created);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const handleReplacePdf = async (file: File) => {
    if (!activeTemplate) return handleUploadNewPdf(file);
    setError(null);
    setUploading(true);
    try {
      const localBytes = new Uint8Array(await file.arrayBuffer());
      void renderPdfFirstPagePreview(localBytes).catch(() => null);

      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/admin/certificates/templates/${activeTemplate.id}`, {
        method: "PATCH",
        body: form,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.template) {
        throw new Error(data?.message ?? "Could not replace PDF file.");
      }
      const updated = data.template as CertificateTemplateSummary;
      localPdfCacheRef.current.set(updated.id, localBytes);
      setTemplates((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setPdfBytes(localBytes);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const handleSaveTemplate = async (): Promise<boolean> => {
    if (!activeTemplate) return false;
    setSaving(true);
    setError(null);
    try {
      const res = await api<{ template: CertificateTemplateSummary }>(
        `/api/admin/certificates/templates/${activeTemplate.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: templateName.trim() || activeTemplate.name,
            fields: fields.map((f) => ({ ...f, label: f.label.trim() || "Text" })),
            emailSubject,
            emailBody,
          }),
        }
      );
      setTemplates((prev) =>
        prev.map((t) => (t.id === res.template.id ? res.template : t))
      );
      setDirty(false);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2000);
      return true;
    } catch (e) {
      setError(detailedErrorMessage(e));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async () => {
    if (!activeTemplate) return;
    if (!window.confirm(`Delete template "${activeTemplate.name}"?`)) return;
    setError(null);
    try {
      await api(`/api/admin/certificates/templates/${activeTemplate.id}`, {
        method: "DELETE",
      });
      localPdfCacheRef.current.delete(activeTemplate.id);
      const remaining = templates.filter((t) => t.id !== activeTemplate.id);
      setTemplates(remaining);
      applyTemplateSelection(remaining[0] ?? null);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const handleUploadFont = async (file: File) => {
    if (!activeTemplate) return;
    setError(null);
    try {
      const form = new FormData();
      form.append("fontFile", file);
      const res = await fetch(`/api/admin/certificates/templates/${activeTemplate.id}`, {
        method: "PATCH",
        body: form,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.template) {
        throw new Error(data?.message ?? "Could not upload custom font.");
      }
      const updated = data.template as CertificateTemplateSummary;
      setTemplates((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      const newest = updated.customFonts[updated.customFonts.length - 1];
      if (newest) {
        const fontBytes = new Uint8Array(await file.arrayBuffer());
        setFontBytesMap((prev) => ({ ...prev, [newest.key]: fontBytes }));
        if (selectedFieldId) {
          updateField(selectedFieldId, { fontFamily: `custom:${newest.key}` });
        }
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const handleRemoveFont = async (fontKey: string) => {
    if (!activeTemplate) return;
    setError(null);
    try {
      const res = await api<{ template: CertificateTemplateSummary }>(
        `/api/admin/certificates/templates/${activeTemplate.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ removeFontKey: fontKey }),
        }
      );
      setTemplates((prev) =>
        prev.map((t) => (t.id === res.template.id ? res.template : t))
      );
      setFields((prev) =>
        prev.map((f) =>
          f.fontFamily === `custom:${fontKey}`
            ? { ...f, fontFamily: "Helvetica-Bold" }
            : f
        )
      );
      // The saved layout still names the removed font, so it needs saving again.
      if (fields.some((f) => f.fontFamily === `custom:${fontKey}`)) setDirty(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const addField = (preset: FieldTokenPreset) => {
    const pw = activeTemplate?.pageWidth ?? 842;
    const ph = activeTemplate?.pageHeight ?? 595;
    const stagger = (fields.length % 6) * 24;
    const boxWidth = Math.round(pw * 0.56);
    const id = `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const nextField: CertificateField = {
      id,
      label: preset.label,
      template: preset.template,
      x: Math.round((pw - boxWidth) / 2),
      y: Math.round(ph * 0.35 + stagger),
      width: boxWidth,
      fontSize: preset.defaultSize ?? 18,
      fontFamily: preset.defaultFont ?? "Helvetica-Bold",
      color: "#111827",
      align: "center",
      transform: "none",
      autoFit: true,
      opacity: 1,
    };

    setFields((prev) => [...prev, nextField]);
    setSelectedFieldId(id);
    setDirty(true);
  };

  const addStarterPack = () => {
    const pw = activeTemplate?.pageWidth ?? 842;
    const ph = activeTemplate?.pageHeight ?? 595;
    const stamp = Date.now().toString(36);
    const starter: CertificateField[] = [
      {
        id: `f-name-${stamp}`,
        label: "Participant Name",
        template: "{{name}}",
        x: Math.round(pw * 0.14),
        y: Math.round(ph * 0.43),
        width: Math.round(pw * 0.72),
        fontSize: 34,
        fontFamily: "Times-Bold",
        color: "#111827",
        align: "center",
        transform: "none",
        autoFit: true,
        opacity: 1,
      },
      {
        id: `f-meta-${stamp}`,
        label: "Branch & Roll No",
        template: "{{branch}} · {{rollNo}}",
        x: Math.round(pw * 0.2),
        y: Math.round(ph * 0.54),
        width: Math.round(pw * 0.6),
        fontSize: 14,
        fontFamily: "Helvetica",
        color: "#374151",
        align: "center",
        transform: "none",
        autoFit: true,
        opacity: 1,
      },
      {
        id: `f-event-${stamp}`,
        label: "Event Title",
        template: "{{eventTitle}}",
        x: Math.round(pw * 0.2),
        y: Math.round(ph * 0.63),
        width: Math.round(pw * 0.6),
        fontSize: 18,
        fontFamily: "Helvetica-Bold",
        color: "#111827",
        align: "center",
        transform: "none",
        autoFit: true,
        opacity: 1,
      },
      {
        id: `f-id-${stamp}`,
        label: "Certificate ID",
        template: "ID: {{certificateId}}",
        x: Math.round(pw * 0.05),
        y: Math.round(ph * 0.91),
        width: Math.round(pw * 0.35),
        fontSize: 10,
        fontFamily: "Courier",
        color: "#4B5563",
        align: "left",
        transform: "none",
        autoFit: true,
        opacity: 0.9,
      },
    ];
    setFields(starter);
    setSelectedFieldId(starter[0].id);
    setDirty(true);
  };

  const updateField = useCallback((id: string, patch: Partial<CertificateField>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
    setDirty(true);
  }, []);

  const deleteField = useCallback((id: string) => {
    setFields((prev) => prev.filter((f) => f.id !== id));
    setSelectedFieldId((curr) => (curr === id ? null : curr));
    setDirty(true);
  }, []);

  const duplicateSelectedField = () => {
    const src = fields.find((f) => f.id === selectedFieldId);
    if (!src) return;
    const id = `f-${Date.now().toString(36)}`;
    const copy: CertificateField = {
      ...src,
      id,
      label: `${src.label} (Copy)`,
      x: src.x + 16,
      y: src.y + 16,
    };
    setFields((prev) => [...prev, copy]);
    setSelectedFieldId(id);
    setDirty(true);
  };

  const allPeople = useMemo(
    () => [...participants, ...customParticipants],
    [participants, customParticipants]
  );

  const previewRows = useMemo(() => {
    if (allPeople.length === 0) {
      return [
        {
          label: "Sample Participant",
          data: {
            name: "Aarav Sharma",
            email: "aarav@example.edu",
            rollNo: "230101042",
            branch: "CSE",
            year: "2",
            teamName: "Binary Wizards",
            role: "Team Leader",
            registrationId: "PTSC26E104",
            certificateId: "PTSC-CERT-8F4A2C19",
            eventTitle: eventMeta.title || "HackFest '26",
            eventDate: eventMeta.date || "29 Nov 2026",
            venue: eventMeta.venue || "Main Auditorium",
            issueDate: eventMeta.issueDate,
          },
        },
      ];
    }
    return allPeople.map((p) => ({
      label: p.name,
      data: participantDataMap(p, eventMeta),
    }));
  }, [allPeople, eventMeta]);

  const discoveredCsvKeys = useMemo(() => {
    const keys = new Map(customFieldKeys.map((k) => [k.key, k.label]));
    for (const p of customParticipants) {
      for (const k of Object.keys(p.extra)) {
        if (!keys.has(k)) keys.set(k, k);
      }
    }
    return [...keys.entries()].map(([key, label]) => ({ key, label }));
  }, [customFieldKeys, customParticipants]);

  const selectedField = useMemo(
    () => fields.find((f) => f.id === selectedFieldId) ?? null,
    [fields, selectedFieldId]
  );

  const selectedPeople = useMemo(
    () => allPeople.filter((p) => selectedParticipantIds.has(p.id)),
    [allPeople, selectedParticipantIds]
  );

  const handleInspectRealPdf = async (previewIndex: number) => {
    if (!pdfBytes) return;
    setInspectingPdf(true);
    setError(null);
    try {
      const row = previewRows[previewIndex] ?? previewRows[0];
      const out = await renderCertificatePdf(pdfBytes, fields, row.data, fontBytesMap);
      setPreviewModal({
        bytes: out,
        title: `Certificate Preview — ${row.label}`,
        fileName: `${sanitizeFilename(row.label, "certificate")}-preview.pdf`,
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setInspectingPdf(false);
    }
  };

  const handlePreviewParticipantPdf = async (p: CertificateParticipant) => {
    if (!pdfBytes) return;
    setError(null);
    try {
      const data = participantDataMap(p, eventMeta);
      const out = await renderCertificatePdf(pdfBytes, fields, data, fontBytesMap);
      setPreviewModal({
        bytes: out,
        title: `Certificate — ${p.name}`,
        fileName: `${sanitizeFilename(p.name, "participant")}-certificate.pdf`,
      });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Studio Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#111113] p-4">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          {events.length > 0 && (
            <EventSelect events={events} value={eventId} onChange={(id) => okToLeave() && onChangeEvent(id)} />
          )}

          {templates.length > 0 && (
            <div className="flex items-center gap-2 min-w-0">
              <Dropdown
                size="sm"
                aria-label="Certificate template"
                value={selectedTemplateId}
                onChange={(nextId) => {
                  if (nextId === selectedTemplateId || !okToLeave()) return;
                  const found = templates.find((t) => t.id === nextId) ?? null;
                  applyTemplateSelection(found);
                }}
                options={templates.map((t) => ({
                  value: t.id,
                  label: `${t.name} (${t.fields.length} fields)`,
                }))}
                className="min-w-[200px]"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={pdfInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              handleUploadNewPdf(file);
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileUp className="h-3.5 w-3.5" />
            )}
            <span>{activeTemplate ? "New PDF Template" : "Upload PDF Template"}</span>
          </button>

          {activeTemplate && (
            <>
              <button
                type="button"
                onClick={handleSaveTemplate}
                disabled={saving}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  dirty
                    ? "bg-lime-400 text-black hover:bg-lime-300"
                    : "bg-white text-black hover:bg-neutral-200"
                }`}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : savedFlash ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>
                  {saving
                    ? "Saving…"
                    : savedFlash
                      ? "Saved"
                      : dirty
                        ? "Save Layout*"
                        : "Save Layout"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDeleteTemplate}
                title="Delete template"
                aria-label="Delete template"
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-neutral-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Template Name + Sub-navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <PillTabs
          label="Certificate studio sections"
          options={[
            "Design Studio",
            "Participants & Download",
            "Mail Certificates",
          ] as const}
          value={step}
          onChange={setStep}
        />

        {activeTemplate && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="text-neutral-500" htmlFor="cert-template-name">
              Template:
            </label>
            <input
              id="cert-template-name"
              type="text"
              value={templateName}
              onChange={(e) => {
                setTemplateName(e.target.value);
                setDirty(true);
              }}
              className="rounded-xl border border-white/10 bg-[#121215] px-3 py-1.5 text-xs font-medium text-white focus:border-white/30 focus:outline-none"
            />
            <label className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-neutral-300 hover:bg-white/[0.07] cursor-pointer">
              Replace PDF
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) handleReplacePdf(file);
                }}
                className="hidden"
              />
            </label>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Step Content */}
      {step === "Design Studio" && (
        <>
          {loadingTemplates || loadingPdf ? (
            <LoadingBlock label="Loading certificate template…" />
          ) : !activeTemplate || !pdfBytes ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverUpload(true);
              }}
              onDragLeave={() => setDragOverUpload(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverUpload(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleUploadNewPdf(file);
              }}
              onClick={() => pdfInputRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed p-12 text-center transition-colors cursor-pointer ${
                dragOverUpload
                  ? "border-lime-400 bg-lime-400/10"
                  : "border-white/15 bg-[#111113] hover:border-white/30 hover:bg-white/[0.03]"
              }`}
            >
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-lime-400">
                {uploading ? (
                  <Loader2 className="h-7 w-7 animate-spin" />
                ) : (
                  <UploadCloud className="h-7 w-7" />
                )}
              </div>
              <h3 className="text-base font-semibold text-white">
                {uploading ? "Uploading PDF template…" : "Upload your Certificate PDF Template"}
              </h3>
              <p className="mt-1.5 max-w-md text-xs text-neutral-400 leading-relaxed">
                Drag and drop your blank certificate design (PDF, max 8 MB), or click to browse.
                You&apos;ll be able to place dynamic participant names, roll numbers, team names,
                and certificate IDs right on top of it.
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black">
                <Award className="h-4 w-4" />
                <span>Choose PDF File</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              <div className="xl:col-span-3">
                <FieldSidebar
                  fields={fields}
                  selectedFieldId={selectedFieldId}
                  customFieldKeys={discoveredCsvKeys}
                  onAddField={addField}
                  onAddStarterPack={addStarterPack}
                  onSelectField={setSelectedFieldId}
                  onToggleHidden={(id) => {
                    const curr = fields.find((f) => f.id === id);
                    if (curr) updateField(id, { hidden: !curr.hidden });
                  }}
                  onToggleLocked={(id) => {
                    const curr = fields.find((f) => f.id === id);
                    if (curr) updateField(id, { locked: !curr.locked });
                  }}
                  onDeleteField={deleteField}
                />
              </div>

              <div className="xl:col-span-6 min-w-0">
                <PdfCanvasEditor
                  pdfBytes={pdfBytes}
                  pageWidth={activeTemplate.pageWidth}
                  pageHeight={activeTemplate.pageHeight}
                  fields={fields}
                  selectedFieldId={selectedFieldId}
                  customFonts={activeTemplate.customFonts}
                  fontBytesMap={fontBytesMap}
                  previewRows={previewRows}
                  onSelectField={setSelectedFieldId}
                  onUpdateField={updateField}
                  onDeleteField={deleteField}
                  onInspectRealPdf={handleInspectRealPdf}
                  inspectingPdf={inspectingPdf}
                />
              </div>

              <div className="xl:col-span-3">
                <FieldInspector
                  field={selectedField}
                  pageWidth={activeTemplate.pageWidth}
                  pageHeight={activeTemplate.pageHeight}
                  customFonts={activeTemplate.customFonts}
                  onChange={(patch) => {
                    if (selectedFieldId) updateField(selectedFieldId, patch);
                  }}
                  onDuplicate={duplicateSelectedField}
                  onDelete={() => {
                    if (selectedFieldId) deleteField(selectedFieldId);
                  }}
                  onUploadFont={handleUploadFont}
                  onRemoveFont={handleRemoveFont}
                />
              </div>
            </div>
          )}
        </>
      )}

      {step === "Participants & Download" && (
        <ParticipantsGeneratePanel
          participants={participants}
          customParticipants={customParticipants}
          selectedIds={selectedParticipantIds}
          onChangeSelectedIds={setSelectedParticipantIds}
          onAddCustomParticipants={(rows) =>
            setCustomParticipants((prev) => [...prev, ...rows])
          }
          onRemoveCustomParticipant={(id) => {
            setCustomParticipants((prev) => prev.filter((p) => p.id !== id));
            setSelectedParticipantIds((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            });
          }}
          pdfBytes={pdfBytes}
          fields={fields}
          fontBytesMap={fontBytesMap}
          eventMeta={eventMeta}
          onPreviewParticipantPdf={handlePreviewParticipantPdf}
          onGoToMail={() => setStep("Mail Certificates")}
        />
      )}

      {step === "Mail Certificates" && (
        <MailCertificatesPanel
          templateId={activeTemplate?.id ?? null}
          pdfBytes={pdfBytes}
          fields={fields}
          fontBytesMap={fontBytesMap}
          hasUnsavedLayout={dirty}
          onSaveTemplateFirst={handleSaveTemplate}
          eventMeta={eventMeta}
          selectedParticipants={selectedPeople}
          subject={emailSubject}
          body={emailBody}
          onChangeSubject={(v) => {
            setEmailSubject(v);
            setDirty(true);
          }}
          onChangeBody={(v) => {
            setEmailBody(v);
            setDirty(true);
          }}
          onSaveEmailCopy={async () => {
            if (!(await handleSaveTemplate())) throw new Error("Couldn't save the email. See the message above.");
          }}
          defaultTestEmail={currentUser.email}
          onMailed={handleMailed}
        />
      )}

      <PdfPreviewModal
        pdfBytes={previewModal?.bytes ?? null}
        title={previewModal?.title ?? "Certificate Preview"}
        fileName={previewModal?.fileName ?? "certificate.pdf"}
        onClose={() => setPreviewModal(null)}
      />
    </div>
  );
}
