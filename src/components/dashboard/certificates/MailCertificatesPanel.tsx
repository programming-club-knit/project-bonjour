"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  Mail,
  Save,
  Send,
  Settings2,
  Sparkles,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api-client";
import {
  renderCertificatePngBytes,
  uint8ToBase64,
} from "@/lib/certificates/pdf-preview";
import type { FontBytesMap } from "@/lib/certificates/render";
import {
  BUILTIN_FIELD_PRESETS,
  interpolateTemplate,
  participantDataMap,
  type CertificateAttachmentFormat,
  type CertificateField,
  type CertificateParticipant,
} from "@/lib/certificates/types";
import { isEmailAddress, type MailerStatusView } from "@/lib/mail/types";

interface DeliveryResult {
  id: string;
  email: string;
  name: string;
  status: "sent" | "failed";
  error?: string;
}

interface MailCertificatesPanelProps {
  templateId: string | null;
  pdfBytes: Uint8Array | null;
  fields: CertificateField[];
  fontBytesMap: FontBytesMap;
  hasUnsavedLayout: boolean;
  onSaveTemplateFirst: () => Promise<boolean>;
  eventMeta: { id: string; title: string; date: string; venue: string; issueDate: string };
  selectedParticipants: CertificateParticipant[];
  subject: string;
  body: string;
  onChangeSubject: (v: string) => void;
  onChangeBody: (v: string) => void;
  onSaveEmailCopy: () => Promise<void>;
  defaultTestEmail: string;
  /** Called after a run with the ids that were sent, so they show as mailed. */
  onMailed: (sentIds: string[]) => Promise<void>;
}

const PDF_BATCH_SIZE = 5;
const PNG_BATCH_SIZE = 2;

export default function MailCertificatesPanel({
  templateId,
  pdfBytes,
  fields,
  fontBytesMap,
  hasUnsavedLayout,
  onSaveTemplateFirst,
  eventMeta,
  selectedParticipants,
  subject,
  body,
  onChangeSubject,
  onChangeBody,
  onSaveEmailCopy,
  defaultTestEmail,
  onMailed,
}: MailCertificatesPanelProps) {
  const [mailerStatus, setMailerStatus] = useState<MailerStatusView | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [attachmentFormat, setAttachmentFormat] = useState<CertificateAttachmentFormat>("pdf");
  const [skipAlreadyMailed, setSkipAlreadyMailed] = useState(true);
  const [testEmail, setTestEmail] = useState(defaultTestEmail);
  const [savingCopy, setSavingCopy] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [results, setResults] = useState<DeliveryResult[]>([]);
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    api<MailerStatusView>("/api/admin/certificates/mail-status")
      .then((res) => setMailerStatus(res))
      .catch((e) => setStatusError(errorMessage(e)));
  }, []);

  const validSelected = useMemo(
    () =>
      selectedParticipants.filter((p) => {
        if (!isEmailAddress(p.email)) return false;
        if (skipAlreadyMailed && p.alreadyMailed) return false;
        return true;
      }),
    [selectedParticipants, skipAlreadyMailed]
  );

  const missingEmailCount = selectedParticipants.filter(
    (p) => !isEmailAddress(p.email)
  ).length;
  const skippedMailedCount = skipAlreadyMailed
    ? selectedParticipants.filter((p) => isEmailAddress(p.email) && p.alreadyMailed).length
    : 0;

  const previewParticipant = validSelected[0] ?? selectedParticipants[0] ?? null;
  const previewData = previewParticipant
    ? participantDataMap(previewParticipant, eventMeta)
    : {
        name: "Aarav Sharma",
        email: "aarav@example.edu",
        rollNo: "230101042",
        branch: "CSE",
        year: "2",
        teamName: "Binary Wizards",
        role: "Participant",
        registrationId: "PTSC26E104",
        certificateId: "PTSC-CERT-8F4A2C",
        eventTitle: eventMeta.title || "PTSC Event",
        eventDate: eventMeta.date || "Today",
        venue: eventMeta.venue || "Campus",
        issueDate: eventMeta.issueDate,
      };

  const handleSaveCopy = async () => {
    setSavingCopy(true);
    setBanner(null);
    try {
      await onSaveEmailCopy();
      setBanner({ tone: "ok", text: "Email subject & body saved to template." });
    } catch (e) {
      setBanner({ tone: "err", text: errorMessage(e) });
    } finally {
      setSavingCopy(false);
    }
  };

  const ensureTemplateSaved = async (): Promise<boolean> => {
    if (!templateId) {
      setBanner({
        tone: "err",
        text: "Upload and save a PDF template in the Design Studio tab first.",
      });
      return false;
    }
    if (hasUnsavedLayout) {
      const ok = await onSaveTemplateFirst();
      if (!ok) {
        setBanner({ tone: "err", text: "Could not save your latest template layout." });
        return false;
      }
    }
    return true;
  };

  const handleSendTest = async () => {
    if (!testEmail.trim() || !testEmail.includes("@")) {
      setBanner({ tone: "err", text: "Enter a valid test recipient email." });
      return;
    }
    if (attachmentFormat === "png" && !pdfBytes) {
      setBanner({ tone: "err", text: "Upload a PDF template before sending a PNG certificate." });
      return;
    }
    if (!(await ensureTemplateSaved()) || !templateId) return;

    setSendingTest(true);
    setBanner(null);
    try {
      const pngB64 =
        attachmentFormat === "png" && pdfBytes
          ? uint8ToBase64(
              await renderCertificatePngBytes(pdfBytes, fields, previewData, fontBytesMap)
            )
          : undefined;

      const res = await api<{
        sentCount: number;
        failedCount: number;
        results: DeliveryResult[];
      }>("/api/admin/certificates/send", {
        method: "POST",
        body: JSON.stringify({
          templateId,
          eventId: eventMeta.id || null,
          subject,
          body,
          attachmentFormat,
          isTest: true,
          recipients: [
            {
              id: "test-recipient",
              registrationObjectId: null,
              name: previewData.name || "Test Recipient",
              email: testEmail.trim(),
              data: previewData,
              ...(pngB64 ? { attachmentBase64: pngB64 } : {}),
            },
          ],
        }),
      });
      if (res.sentCount > 0) {
        setBanner({
          tone: "ok",
          text: `Test ${attachmentFormat.toUpperCase()} certificate emailed to ${testEmail.trim()}.`,
        });
      } else {
        setBanner({
          tone: "err",
          text: res.results[0]?.error || "Test email failed.",
        });
      }
    } catch (e) {
      setBanner({ tone: "err", text: errorMessage(e) });
    } finally {
      setSendingTest(false);
    }
  };

  const handleBulkSend = async () => {
    if (validSelected.length === 0) {
      setBanner({ tone: "err", text: "No eligible recipients selected." });
      return;
    }
    if (attachmentFormat === "png" && !pdfBytes) {
      setBanner({ tone: "err", text: "Upload a PDF template before sending PNG certificates." });
      return;
    }
    if (!(await ensureTemplateSaved()) || !templateId) return;

    const ok = window.confirm(
      `Send personalized ${attachmentFormat.toUpperCase()} certificates to ${validSelected.length} participant${
        validSelected.length === 1 ? "" : "s"
      }?`
    );
    if (!ok) return;

    setSendingBulk(true);
    setBanner(null);
    setResults([]);
    setProgress({ done: 0, total: validSelected.length });

    const batchSize = attachmentFormat === "png" ? PNG_BATCH_SIZE : PDF_BATCH_SIZE;
    const allResults: DeliveryResult[] = [];
    try {
      for (let i = 0; i < validSelected.length; i += batchSize) {
        const chunk = validSelected.slice(i, i + batchSize);
        const recipientsPayload = await Promise.all(
          chunk.map(async (p) => {
            const data = participantDataMap(p, eventMeta);
            const attachmentBase64 =
              attachmentFormat === "png" && pdfBytes
                ? uint8ToBase64(
                    await renderCertificatePngBytes(pdfBytes, fields, data, fontBytesMap)
                  )
                : undefined;
            return {
              id: p.id,
              registrationObjectId: p.registrationObjectId,
              name: p.name,
              email: p.email,
              data,
              ...(attachmentBase64 ? { attachmentBase64 } : {}),
            };
          })
        );

        const res = await api<{ results: DeliveryResult[] }>(
          "/api/admin/certificates/send",
          {
            method: "POST",
            body: JSON.stringify({
              templateId,
              eventId: eventMeta.id || null,
              subject,
              body,
              attachmentFormat,
              isTest: false,
              recipients: recipientsPayload,
            }),
          }
        );
        allResults.push(...res.results);
        setResults([...allResults]);
        setProgress({
          done: Math.min(validSelected.length, i + chunk.length),
          total: validSelected.length,
        });
      }

      const sent = allResults.filter((r) => r.status === "sent").length;
      const failed = allResults.length - sent;
      setBanner({
        tone: failed === 0 ? "ok" : "err",
        text: `Finished: ${sent} sent${failed ? `, ${failed} failed` : ""}.`,
      });
    } catch (e) {
      const sent = allResults.filter((r) => r.status === "sent").length;
      setBanner({
        tone: "err",
        text: `Stopped after ${sent} of ${validSelected.length}: ${errorMessage(e)}`,
      });
    } finally {
      // Also after a stop, so trying again skips whoever already got theirs.
      if (allResults.length > 0) {
        await onMailed(allResults.filter((r) => r.status === "sent").map((r) => r.id));
      }
      setSendingBulk(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mail Provider Status Banner */}
      {statusError ? (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-400">
          {statusError}
        </div>
      ) : mailerStatus && !mailerStatus.configured ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs text-amber-200">
          <div className="flex items-start gap-2.5">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
            <div className="space-y-1">
              <p className="font-semibold text-white">
                No email provider is configured yet
              </p>
              <p className="text-amber-200/80 leading-relaxed">
                Configure Resend, Brevo, or Amazon SES in Configuration to send certificates directly from the studio.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/configuration"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-neutral-200 transition-colors shrink-0"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Configure Mail Service</span>
          </Link>
        </div>
      ) : mailerStatus?.configured ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Mail ready via <strong className="text-white">{mailerStatus.providerLabel}</strong> · Sending as{" "}
              <strong className="text-white">{mailerStatus.from}</strong>
            </span>
          </div>
          <Link
            href="/dashboard/configuration"
            className="text-[11px] font-medium text-emerald-200 underline hover:text-white"
          >
            Switch / Configure Provider
          </Link>
        </div>
      ) : null}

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
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Email Composer */}
        <div className="lg:col-span-7 space-y-4 rounded-2xl border border-white/10 bg-[#111113] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Email Message</h3>
            <button
              type="button"
              onClick={handleSaveCopy}
              disabled={!templateId || savingCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-white/10 cursor-pointer disabled:opacity-40"
            >
              {savingCopy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save Copy</span>
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => onChangeSubject(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2.5 text-xs text-white focus:border-white/30 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">
              Body
            </label>
            <textarea
              rows={8}
              value={body}
              onChange={(e) => onChangeBody(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2.5 text-xs text-white leading-relaxed focus:border-white/30 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-neutral-500 mr-1">Insert token:</span>
              {BUILTIN_FIELD_PRESETS.slice(0, 7).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onChangeBody(`${body}${body.endsWith(" ") || !body ? "" : " "}${p.template}`)}
                  className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-neutral-300 hover:bg-white/10 cursor-pointer"
                >
                  {p.template}
                </button>
              ))}
            </div>
          </div>

          {/* Preview rendered email */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Preview ({previewData.name})
            </p>
            <p className="text-xs font-semibold text-white">
              {interpolateTemplate(subject, previewData)}
            </p>
            <p className="whitespace-pre-wrap text-[11px] text-neutral-400 leading-relaxed">
              {interpolateTemplate(body, previewData)}
            </p>
          </div>
        </div>

        {/* Dispatch & Test */}
        <div className="lg:col-span-5 space-y-4">
          {/* Test Send */}
          <div className="rounded-2xl border border-white/10 bg-[#111113] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-lime-400" />
              <span>Send Test Email</span>
            </h3>
            <p className="text-xs text-neutral-400">
              Send a sample {attachmentFormat.toUpperCase()} certificate to verify appearance and inbox delivery before emailing participants.
            </p>
            <div className="flex gap-2">
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="your-email@example.com"
                className="flex-1 rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSendTest}
                disabled={sendingTest || !mailerStatus?.configured || !templateId}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {sendingTest ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Test</span>
              </button>
            </div>
          </div>

          {/* Bulk Dispatch */}
          <div className="rounded-2xl border border-white/10 bg-[#111113] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Mail className="h-4 w-4 text-blue-400" />
              <span>Bulk Dispatch</span>
            </h3>

            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Attachment Format
              </label>
              <div className="grid grid-cols-2 rounded-xl border border-white/10 bg-[#18181b] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAttachmentFormat("pdf")}
                  className={`rounded-lg py-1.5 font-medium transition-colors cursor-pointer ${
                    attachmentFormat === "pdf"
                      ? "bg-white/15 text-white"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  PDF (.pdf)
                </button>
                <button
                  type="button"
                  onClick={() => setAttachmentFormat("png")}
                  className={`rounded-lg py-1.5 font-medium transition-colors cursor-pointer ${
                    attachmentFormat === "png"
                      ? "bg-white/15 text-white"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  PNG Image (.png)
                </button>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-400">Selected participants</span>
                <span className="font-mono text-white">{selectedParticipants.length}</span>
              </div>
              {missingEmailCount > 0 && (
                <div className="flex justify-between text-amber-400">
                  <span>Missing valid email</span>
                  <span className="font-mono">{missingEmailCount}</span>
                </div>
              )}
              {skippedMailedCount > 0 && (
                <div className="flex justify-between text-neutral-400">
                  <span>Skipped (already sent)</span>
                  <span className="font-mono">{skippedMailedCount}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-white/[0.08] pt-2 font-semibold">
                <span className="text-white">Ready to send</span>
                <span className="font-mono text-lime-300">{validSelected.length}</span>
              </div>
            </div>

            <label className="flex items-center justify-between gap-2 text-xs text-neutral-300 cursor-pointer">
              <span>Skip participants already mailed for this event</span>
              <input
                type="checkbox"
                checked={skipAlreadyMailed}
                onChange={(e) => setSkipAlreadyMailed(e.target.checked)}
                className="h-4 w-4 accent-lime-400 cursor-pointer"
              />
            </label>

            {progress && (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-neutral-300">
                  <span>{sendingBulk ? "Sending certificates…" : "Completed"}</span>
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
              onClick={handleBulkSend}
              disabled={
                sendingBulk ||
                validSelected.length === 0 ||
                !mailerStatus?.configured ||
                !templateId
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-neutral-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {sendingBulk ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>
                {sendingBulk
                  ? "Sending…"
                  : `Send ${validSelected.length} Certificate${validSelected.length === 1 ? "" : "s"}`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Delivery Results */}
      {results.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#111113] p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            Delivery Results ({results.length})
          </h3>
          <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06] text-xs">
            {results.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-medium text-white truncate">{r.name}</p>
                  <p className="text-[11px] text-neutral-400 truncate">{r.email}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {r.status === "sent" ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Sent</span>
                    </span>
                  ) : (
                    <span
                      title={r.error}
                      className="inline-flex items-center gap-1 text-red-400 max-w-[220px] truncate"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{r.error || "Failed"}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
