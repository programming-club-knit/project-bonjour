"use client";

import { useEffect, useState } from "react";
import { Loader2, MailCheck, RotateCcw, Save } from "lucide-react";
import { ErrorBanner, LoadingBlock } from "@/components/dashboard/ListStates";
import { api, errorMessage } from "@/lib/api-client";
import { interpolateTemplate } from "@/lib/certificates/types";
import {
  DEFAULT_PARTICIPATION_BODY,
  DEFAULT_PARTICIPATION_SUBJECT,
  DEFAULT_REGISTRATION_BODY,
  DEFAULT_REGISTRATION_SUBJECT,
  type MailContentTemplates,
} from "@/lib/mail/types";

const SAMPLE_DATA = {
  name: "Aarav Sharma",
  eventTitle: "HackFest '26",
  registrationId: "PTSC26E104",
  teamName: "Binary Wizards",
  teamLine: "\nTeam: Binary Wizards",
  eventDate: "29 Nov 2026",
  venue: "Main Auditorium",
};

const TOKENS = [
  "{{name}}",
  "{{eventTitle}}",
  "{{registrationId}}",
  "{{eventDate}}",
  "{{venue}}",
  "{{teamName}}",
  "{{teamLine}}",
];

export default function EmailTemplatesPanel() {
  const [form, setForm] = useState<MailContentTemplates>({
    registrationSubject: DEFAULT_REGISTRATION_SUBJECT,
    registrationBody: DEFAULT_REGISTRATION_BODY,
    participationSubject: DEFAULT_PARTICIPATION_SUBJECT,
    participationBody: DEFAULT_PARTICIPATION_BODY,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ templates: MailContentTemplates }>("/api/admin/mail/templates")
      .then((res) => {
        if (!cancelled) setForm(res.templates);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await api<{ message: string; templates: MailContentTemplates }>(
        "/api/admin/mail/templates",
        {
          method: "PUT",
          body: JSON.stringify(form),
        }
      );
      setForm(res.templates);
      setSavedMsg(res.message);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm({
      registrationSubject: DEFAULT_REGISTRATION_SUBJECT,
      registrationBody: DEFAULT_REGISTRATION_BODY,
      participationSubject: DEFAULT_PARTICIPATION_SUBJECT,
      participationBody: DEFAULT_PARTICIPATION_BODY,
    });
    setSavedMsg(null);
  };

  if (loading) return <LoadingBlock label="Loading email content templates…" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#111113] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-neutral-300">
          <MailCheck className="h-4 w-4 text-lime-400 shrink-0" />
          <span>
            Customize the plain-text email content used for automatic registration confirmations and event participation emails.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-neutral-300 hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Save Templates</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {savedMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          <span>{savedMsg}</span>
          <button type="button" onClick={() => setSavedMsg(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="text-neutral-500 mr-1">Available placeholders:</span>
        {TOKENS.map((t) => (
          <code
            key={t}
            className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-neutral-300"
          >
            {t}
          </code>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Registration Confirmation Template */}
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#111113] p-5">
          <div>
            <h3 className="text-sm font-semibold text-white">Registration Confirmation Email</h3>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              Sent automatically when someone registers for an event (when enabled in Configuration).
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Subject
            </label>
            <input
              type="text"
              value={form.registrationSubject}
              onChange={(e) => setForm({ ...form, registrationSubject: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Plain-Text Body
            </label>
            <textarea
              rows={9}
              value={form.registrationBody}
              onChange={(e) => setForm({ ...form, registrationBody: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2.5 text-xs text-white leading-relaxed focus:border-white/30 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Sample Preview
            </p>
            <p className="text-xs font-semibold text-white">
              {interpolateTemplate(form.registrationSubject, SAMPLE_DATA)}
            </p>
            <p className="whitespace-pre-wrap text-[11px] text-neutral-400 leading-relaxed">
              {interpolateTemplate(form.registrationBody, SAMPLE_DATA)}
            </p>
          </div>
        </div>

        {/* Participation Default Template */}
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#111113] p-5">
          <div>
            <h3 className="text-sm font-semibold text-white">Default Participation Email</h3>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              Pre-fills the Send Event Mail composer and powers retries for participation logs.
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Subject
            </label>
            <input
              type="text"
              value={form.participationSubject}
              onChange={(e) => setForm({ ...form, participationSubject: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Plain-Text Body
            </label>
            <textarea
              rows={9}
              value={form.participationBody}
              onChange={(e) => setForm({ ...form, participationBody: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2.5 text-xs text-white leading-relaxed focus:border-white/30 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Sample Preview
            </p>
            <p className="text-xs font-semibold text-white">
              {interpolateTemplate(form.participationSubject, SAMPLE_DATA)}
            </p>
            <p className="whitespace-pre-wrap text-[11px] text-neutral-400 leading-relaxed">
              {interpolateTemplate(form.participationBody, SAMPLE_DATA)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
