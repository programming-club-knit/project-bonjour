"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Send,
  Users,
} from "lucide-react";
import Dropdown from "@/components/ui/dropdown";
import PillTabs from "@/components/dashboard/PillTabs";
import { ErrorBanner, LoadingBlock } from "@/components/dashboard/ListStates";
import { api, errorMessage } from "@/lib/api-client";
import {
  interpolateTemplate,
  type CertificateParticipant,
} from "@/lib/certificates/types";
import {
  DEFAULT_PARTICIPATION_BODY,
  DEFAULT_PARTICIPATION_SUBJECT,
  isEmailAddress,
  type MailContentTemplates,
  type MailerStatusView,
} from "@/lib/mail/types";

interface SendEventMailPanelProps {
  eventId: string;
  mailerStatus: MailerStatusView | null;
  onSentComplete: () => void;
}

interface ParticipantsRes {
  eventMeta: { id: string; title: string; date: string; venue: string };
  participants: CertificateParticipant[];
}

const BATCH_SIZE = 5;

export default function SendEventMailPanel({
  eventId,
  mailerStatus,
  onSentComplete,
}: SendEventMailPanelProps) {
  const [participants, setParticipants] = useState<CertificateParticipant[]>([]);
  const [eventMeta, setEventMeta] = useState<{ title: string; date: string; venue: string }>({
    title: "Event",
    date: "",
    venue: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [audience, setAudience] = useState<"Attended Only" | "All Registered">("Attended Only");
  const [emailType, setEmailType] = useState<"participation" | "result_selected_members">("participation");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState(DEFAULT_PARTICIPATION_SUBJECT);
  const [body, setBody] = useState(DEFAULT_PARTICIPATION_BODY);

  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [results, setResults] = useState<
    { id: string; name: string; email: string; status: "sent" | "failed"; error?: string }[]
  >([]);
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ templates: MailContentTemplates }>("/api/admin/mail/templates")
      .then((res) => {
        if (cancelled) return;
        setSubject(res.templates.participationSubject);
        setBody(res.templates.participationBody);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    api<ParticipantsRes>(`/api/admin/certificates/participants?eventId=${eventId}`)
      .then((res) => {
        if (cancelled) return;
        setParticipants(res.participants);
        setEventMeta(res.eventMeta);
        const attended = res.participants.filter((p) => p.attended);
        const initial = attended.length > 0 ? attended : res.participants;
        setSelectedIds(new Set(initial.map((p) => p.id)));
        if (attended.length === 0 && res.participants.length > 0) {
          setAudience("All Registered");
        }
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
  }, [eventId]);

  const visiblePeople = useMemo(() => {
    return participants.filter((p) => (audience === "Attended Only" ? p.attended : true));
  }, [participants, audience]);

  const validRecipients = useMemo(
    () =>
      visiblePeople.filter(
        (p) => selectedIds.has(p.id) && isEmailAddress(p.email)
      ),
    [visiblePeople, selectedIds]
  );
  const badEmailCount = visiblePeople.filter(
    (p) => selectedIds.has(p.id) && !isEmailAddress(p.email)
  ).length;

  const buildData = (p: CertificateParticipant): Record<string, string> => ({
    ...p.extra,
    name: p.name,
    email: p.email,
    rollNo: p.rollNo,
    branch: p.branch,
    year: p.year,
    teamName: p.teamName,
    teamLine: p.teamName ? `\nTeam: ${p.teamName}` : "",
    role: p.role,
    registrationId: p.registrationId,
    eventTitle: eventMeta.title,
    eventDate: eventMeta.date,
    venue: eventMeta.venue,
  });

  const handleAudienceChange = (next: "Attended Only" | "All Registered") => {
    setAudience(next);
    const matching = participants.filter((p) => (next === "Attended Only" ? p.attended : true));
    setSelectedIds(new Set(matching.map((p) => p.id)));
  };

  const handleSend = async () => {
    if (validRecipients.length === 0) return;
    if (
      !window.confirm(
        `Send ${emailType === "participation" ? "participation" : "results"} email to ${
          validRecipients.length
        } recipient${validRecipients.length === 1 ? "" : "s"}?`
      )
    ) {
      return;
    }

    setSending(true);
    setBanner(null);
    setResults([]);
    setProgress({ done: 0, total: validRecipients.length });

    const allResults: typeof results = [];
    try {
      for (let i = 0; i < validRecipients.length; i += BATCH_SIZE) {
        const chunk = validRecipients.slice(i, i + BATCH_SIZE);
        const res = await api<{ results: typeof results }>("/api/admin/mail/send", {
          method: "POST",
          body: JSON.stringify({
            eventId,
            emailType,
            subject,
            body,
            recipients: chunk.map((p) => ({
              id: p.id,
              registrationObjectId: p.registrationObjectId,
              name: p.name,
              email: p.email,
              data: buildData(p),
            })),
          }),
        });
        allResults.push(...res.results);
        setResults([...allResults]);
        setProgress({
          done: Math.min(validRecipients.length, i + chunk.length),
          total: validRecipients.length,
        });
      }

      const sent = allResults.filter((r) => r.status === "sent").length;
      const failed = allResults.length - sent;
      setBanner({
        tone: failed === 0 ? "ok" : "err",
        text: `Dispatched: ${sent} sent${failed ? `, ${failed} failed` : ""}.`,
      });
    } catch (e) {
      const sent = allResults.filter((r) => r.status === "sent").length;
      setBanner({
        tone: "err",
        text: `Stopped after ${sent} of ${validRecipients.length}: ${errorMessage(e)} Press Send to continue with the rest.`,
      });
    } finally {
      // Whoever got it is unticked, so sending again reaches only the rest.
      const done = new Set(allResults.filter((r) => r.status === "sent").map((r) => r.id));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !done.has(id))));
      if (allResults.length > 0) onSentComplete();
      setSending(false);
    }
  };

  if (loading) return <LoadingBlock label="Loading event recipients…" />;
  if (error) return <ErrorBanner message={error} onDismiss={() => setError(null)} />;

  const previewSample = validRecipients[0] ?? visiblePeople[0] ?? participants[0];

  return (
    <div className="space-y-5">
      {banner && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            banner.tone === "ok"
              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
              : "border-red-500/25 bg-red-500/10 text-red-400"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Composer */}
        <div className="lg:col-span-7 space-y-4 rounded-2xl border border-white/10 bg-[#111113] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-white">Compose Event Email</h3>
            <Dropdown
              size="sm"
              value={emailType}
              onChange={(v) => setEmailType(v as "participation" | "result_selected_members")}
              options={[
                { value: "participation", label: "Participation Email" },
                { value: "result_selected_members", label: "Results / Selection Email" },
              ]}
              aria-label="Email type"
              className="w-52"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2.5 text-xs text-white focus:border-white/30 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Message Body
            </label>
            <textarea
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2.5 text-xs text-white leading-relaxed focus:border-white/30 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-neutral-500">Tokens:</span>
              {["{{name}}", "{{eventTitle}}", "{{eventDate}}", "{{venue}}", "{{registrationId}}", "{{teamName}}"].map(
                (tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => setBody(`${body}${body.endsWith(" ") || !body ? "" : " "}${tok}`)}
                    className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-neutral-300 hover:bg-white/10 cursor-pointer"
                  >
                    {tok}
                  </button>
                )
              )}
            </div>
          </div>

          {previewSample && (
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Preview ({previewSample.name})
              </p>
              <p className="text-xs font-semibold text-white">
                {interpolateTemplate(subject, buildData(previewSample))}
              </p>
              <p className="whitespace-pre-wrap text-[11px] text-neutral-400 leading-relaxed">
                {interpolateTemplate(body, buildData(previewSample))}
              </p>
            </div>
          )}
        </div>

        {/* Audience Picker */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#111113] p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Users className="h-4 w-4 text-neutral-400" />
                <span>Recipients ({validRecipients.length})</span>
              </h3>
              <PillTabs
                label="Audience filter"
                options={["Attended Only", "All Registered"] as const}
                value={audience}
                onChange={handleAudienceChange}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-neutral-400">
              <span>
                {visiblePeople.length} matching participants
                {badEmailCount > 0 && (
                  <span className="text-amber-400"> · {badEmailCount} without a valid email</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  const allSelected =
                    visiblePeople.length > 0 &&
                    visiblePeople.every((p) => selectedIds.has(p.id));
                  setSelectedIds(
                    allSelected ? new Set() : new Set(visiblePeople.map((p) => p.id))
                  );
                }}
                className="text-lime-300 hover:underline cursor-pointer"
              >
                {visiblePeople.length > 0 && visiblePeople.every((p) => selectedIds.has(p.id))
                  ? "Deselect all"
                  : "Select all"}
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#141417] px-3">
              {visiblePeople.length === 0 ? (
                <p className="py-8 text-center text-xs text-neutral-500">
                  No participants in this audience filter.
                </p>
              ) : (
                visiblePeople.map((p) => {
                  const checked = selectedIds.has(p.id);
                  return (
                    <label
                      key={p.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(selectedIds);
                            if (next.has(p.id)) next.delete(p.id);
                            else next.add(p.id);
                            setSelectedIds(next);
                          }}
                          className="h-4 w-4 rounded accent-lime-400 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-white">{p.name}</p>
                          <p className="truncate text-[11px] text-neutral-400">{p.email}</p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-neutral-500">
                        {p.registrationId}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-3 border-t border-white/[0.08] pt-3">
            {progress && (
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-neutral-300">
                  <span>{sending ? "Sending…" : "Completed"}</span>
                  <span className="font-mono">
                    {progress.done} / {progress.total}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-lime-400 transition-all"
                    style={{
                      width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleSend}
              disabled={sending || validRecipients.length === 0 || !mailerStatus?.configured}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-black hover:bg-neutral-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>
                {sending
                  ? "Sending…"
                  : `Send to ${validRecipients.length} Recipient${validRecipients.length === 1 ? "" : "s"}`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {results.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#111113] p-5 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            Batch Delivery Results
          </h3>
          <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.06] text-xs">
            {results.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 py-2">
                <span className="text-white truncate">
                  {r.name} <span className="text-neutral-500">({r.email})</span>
                </span>
                {r.status === "sent" ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Sent
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-red-400 max-w-[240px] truncate" title={r.error}>
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {r.error || "Failed"}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
