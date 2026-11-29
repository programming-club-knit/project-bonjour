"use client";

import { useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import {
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  FilePlus2,
  FileSpreadsheet,
  Files,
  Loader2,
  Mail,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import PillTabs from "@/components/dashboard/PillTabs";
import { EmptyBlock, SearchInput } from "@/components/dashboard/ListStates";
import {
  mergeCertificatesPdf,
  renderCertificatePdf,
  type FontBytesMap,
} from "@/lib/certificates/render";
import { renderCertificatePngBytes } from "@/lib/certificates/pdf-preview";
import {
  createDeterministicCertificateId,
  participantDataMap,
  sanitizeFilename,
  type CertificateAttachmentFormat,
  type CertificateField,
  type CertificateParticipant,
} from "@/lib/certificates/types";

type AttendanceFilter = "All" | "Present" | "Absent" | "Custom / CSV";

interface ParticipantsGeneratePanelProps {
  participants: CertificateParticipant[];
  customParticipants: CertificateParticipant[];
  selectedIds: Set<string>;
  onChangeSelectedIds: (next: Set<string>) => void;
  onAddCustomParticipants: (rows: CertificateParticipant[]) => void;
  onRemoveCustomParticipant: (id: string) => void;
  pdfBytes: Uint8Array | null;
  fields: CertificateField[];
  fontBytesMap: FontBytesMap;
  eventMeta: { id: string; title: string; date: string; venue: string; issueDate: string };
  onPreviewParticipantPdf: (p: CertificateParticipant) => Promise<void>;
  onGoToMail: () => void;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== "")) rows.push(row);
  return rows;
}

function triggerDownload(bytes: Uint8Array, filename: string, mime: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function ParticipantsGeneratePanel({
  participants,
  customParticipants,
  selectedIds,
  onChangeSelectedIds,
  onAddCustomParticipants,
  onRemoveCustomParticipant,
  pdfBytes,
  fields,
  fontBytesMap,
  eventMeta,
  onPreviewParticipantPdf,
  onGoToMail,
}: ParticipantsGeneratePanelProps) {
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<AttendanceFilter>("All");
  const [downloadFormat, setDownloadFormat] = useState<CertificateAttachmentFormat>("pdf");
  const [search, setSearch] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualRoll, setManualRoll] = useState("");
  const [manualBranch, setManualBranch] = useState("");
  const [manualAward, setManualAward] = useState("");
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const allPeople = useMemo(
    () => [...participants, ...customParticipants],
    [participants, customParticipants]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPeople.filter((p) => {
      if (filter === "Present" && !p.attended) return false;
      if (filter === "Absent" && p.attended) return false;
      if (filter === "Custom / CSV" && p.source === "event") return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.rollNo.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q) ||
        p.registrationId.toLowerCase().includes(q)
      );
    });
  }, [allPeople, filter, search]);

  const selectedPeople = useMemo(
    () => allPeople.filter((p) => selectedIds.has(p.id)),
    [allPeople, selectedIds]
  );

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((p) => selectedIds.has(p.id));

  const toggleAllFiltered = () => {
    const next = new Set(selectedIds);
    if (allFilteredSelected) {
      filtered.forEach((p) => next.delete(p.id));
    } else {
      filtered.forEach((p) => next.add(p.id));
    }
    onChangeSelectedIds(next);
  };

  const toggleOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChangeSelectedIds(next);
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);

    try {
      const text = await file.text();
      const rows = parseCsvRows(text.replace(/^\uFEFF/, ""));
      if (rows.length < 2) {
        setError("CSV needs a header row and at least one participant row.");
        return;
      }

      const headers = rows[0].map((h) => h.trim());
      const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
      const findCol = (...candidates: string[]) =>
        norm.findIndex((h) => candidates.includes(h));

      const nameIdx = findCol("name", "fullname", "participantname");
      const emailIdx = findCol("email", "emailaddress", "mail");
      const rollIdx = findCol("rollno", "roll", "rollnumber", "id");
      const branchIdx = findCol("branch", "department", "dept");
      const yearIdx = findCol("year", "batch");
      const teamIdx = findCol("team", "teamname");
      const roleIdx = findCol("role", "position");

      if (nameIdx === -1) {
        setError("CSV must include a 'name' column.");
        return;
      }

      const imported: CertificateParticipant[] = [];
      const stamp = Date.now().toString(36);

      for (let r = 1; r < rows.length; r++) {
        const cols = rows[r];
        const name = cols[nameIdx] ?? "";
        if (!name) continue;
        const email = emailIdx >= 0 ? (cols[emailIdx] ?? "") : "";
        const rollNo = rollIdx >= 0 ? (cols[rollIdx] ?? "") : "";
        const extra: Record<string, string> = {};
        headers.forEach((header, idx) => {
          if (cols[idx]) extra[header] = cols[idx];
        });

        const id = `csv:${stamp}:${r}`;
        imported.push({
          id,
          registrationObjectId: null,
          registrationId: rollNo || `CSV-${r}`,
          name,
          email,
          rollNo,
          branch: branchIdx >= 0 ? (cols[branchIdx] ?? "") : "",
          year: yearIdx >= 0 ? (cols[yearIdx] ?? "") : "",
          contactNo: "",
          gender: "",
          teamName: teamIdx >= 0 ? (cols[teamIdx] ?? "") : "",
          role: roleIdx >= 0 ? (cols[roleIdx] ?? "") : "Participant",
          attended: true,
          certificateId: createDeterministicCertificateId(
            eventMeta.id || "custom",
            `${id}:${email || name}`
          ),
          alreadyMailed: false,
          mailedAt: null,
          source: "csv",
          extra,
        });
      }

      if (imported.length === 0) {
        setError("No valid participant rows were found in that CSV.");
        return;
      }

      onAddCustomParticipants(imported);
      const next = new Set(selectedIds);
      imported.forEach((p) => next.add(p.id));
      onChangeSelectedIds(next);
      setFilter("Custom / CSV");
    } catch {
      setError("Couldn't read that CSV file.");
    }
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    const id = `manual:${Date.now().toString(36)}`;
    const person: CertificateParticipant = {
      id,
      registrationObjectId: null,
      registrationId: manualRoll.trim() || "MANUAL",
      name: manualName.trim(),
      email: manualEmail.trim(),
      rollNo: manualRoll.trim(),
      branch: manualBranch.trim(),
      year: "",
      contactNo: "",
      gender: "",
      teamName: "",
      role: "Participant",
      attended: true,
      certificateId: createDeterministicCertificateId(
        eventMeta.id || "manual",
        `${id}:${manualEmail || manualName}`
      ),
      alreadyMailed: false,
      mailedAt: null,
      source: "manual",
      extra: manualAward.trim() ? { award: manualAward.trim(), rank: manualAward.trim() } : {},
    };
    onAddCustomParticipants([person]);
    const next = new Set(selectedIds);
    next.add(id);
    onChangeSelectedIds(next);
    setManualName("");
    setManualEmail("");
    setManualRoll("");
    setManualBranch("");
    setManualAward("");
    setShowAddForm(false);
  };

  const ensureReady = () => {
    if (!pdfBytes) {
      setError("Upload a PDF certificate template in the Design Studio tab first.");
      return false;
    }
    if (fields.filter((f) => !f.hidden).length === 0) {
      setError("Place at least one field on the certificate template first.");
      return false;
    }
    if (selectedPeople.length === 0) {
      setError("Select at least one participant below.");
      return false;
    }
    setError(null);
    return true;
  };

  const handleDownloadOne = async (p: CertificateParticipant) => {
    if (!pdfBytes) return;
    setError(null);
    try {
      const data = participantDataMap(p, eventMeta);
      const base = sanitizeFilename(p.name, "participant");
      if (downloadFormat === "png") {
        const png = await renderCertificatePngBytes(pdfBytes, fields, data, fontBytesMap);
        triggerDownload(png, `${base}-certificate.png`, "image/png");
      } else {
        const out = await renderCertificatePdf(pdfBytes, fields, data, fontBytesMap);
        triggerDownload(out, `${base}-certificate.pdf`, "application/pdf");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate certificate.");
    }
  };

  const handleDownloadZip = async () => {
    if (!ensureReady() || !pdfBytes) return;
    setBusyMessage(`Generating ${downloadFormat.toUpperCase()} ZIP archive…`);
    setProgress({ done: 0, total: selectedPeople.length });

    try {
      const zip = new JSZip();
      const usedNames = new Map<string, number>();

      for (let i = 0; i < selectedPeople.length; i++) {
        const p = selectedPeople[i];
        const data = participantDataMap(p, eventMeta);
        const out =
          downloadFormat === "png"
            ? await renderCertificatePngBytes(pdfBytes, fields, data, fontBytesMap)
            : await renderCertificatePdf(pdfBytes, fields, data, fontBytesMap);

        const base = sanitizeFilename(p.name, `participant-${i + 1}`);
        const count = (usedNames.get(base) ?? 0) + 1;
        usedNames.set(base, count);
        const ext = downloadFormat;
        const fileName =
          count === 1 ? `${base}-certificate.${ext}` : `${base}-${count}-certificate.${ext}`;

        zip.file(fileName, out);
        setProgress({ done: i + 1, total: selectedPeople.length });
      }

      setBusyMessage("Compressing ZIP…");
      const zipBytes = await zip.generateAsync({ type: "uint8array" });
      triggerDownload(
        zipBytes,
        `${sanitizeFilename(eventMeta.title, "event")}-certificates-${downloadFormat}.zip`,
        "application/zip"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to build ZIP archive.");
    } finally {
      setBusyMessage(null);
      setProgress(null);
    }
  };

  const handleDownloadMerged = async () => {
    if (!ensureReady() || !pdfBytes) return;
    setBusyMessage("Merging certificates into one PDF…");
    setProgress({ done: 0, total: selectedPeople.length });

    try {
      const rows = selectedPeople.map((p) => participantDataMap(p, eventMeta));
      const merged = await mergeCertificatesPdf(
        pdfBytes,
        fields,
        rows,
        fontBytesMap,
        (done, total) => setProgress({ done, total })
      );
      triggerDownload(
        merged,
        `${sanitizeFilename(eventMeta.title, "event")}-all-certificates.pdf`,
        "application/pdf"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to merge PDFs.");
    } finally {
      setBusyMessage(null);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-400"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search name, roll no., email, team…"
          />
          <PillTabs
            label="Filter participants"
            options={["All", "Present", "Absent", "Custom / CSV"] as const}
            value={filter}
            onChange={setFilter}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-neutral-200 transition-colors hover:bg-white/10 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-neutral-200 transition-colors hover:bg-white/10 cursor-pointer"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Add Person</span>
          </button>
        </div>
      </div>

      {/* Optional Add Person Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddManual}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-2xl border border-white/10 bg-[#111113] p-4"
        >
          <input
            type="text"
            required
            placeholder="Full Name *"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
          />
          <input
            type="email"
            placeholder="Email (for mailing)"
            value={manualEmail}
            onChange={(e) => setManualEmail(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Roll No"
            value={manualRoll}
            onChange={(e) => setManualRoll(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Branch"
            value={manualBranch}
            onChange={(e) => setManualBranch(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Award / Rank (optional)"
            value={manualAward}
            onChange={(e) => setManualAward(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-neutral-200 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </form>
      )}

      {/* Bulk Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#111113] px-4 py-3">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-white">
            {selectedPeople.length} selected
          </span>
          <span className="text-neutral-500">
            of {allPeople.length} total ({filtered.length} shown)
          </span>
          {selectedPeople.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeSelectedIds(new Set())}
              className="text-neutral-400 hover:text-white cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#18181b] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setDownloadFormat("pdf")}
              className={`rounded-lg px-2.5 py-1.5 font-medium cursor-pointer ${
                downloadFormat === "pdf"
                  ? "bg-white/15 text-white"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => setDownloadFormat("png")}
              className={`rounded-lg px-2.5 py-1.5 font-medium cursor-pointer ${
                downloadFormat === "png"
                  ? "bg-white/15 text-white"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              PNG
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={Boolean(busyMessage) || selectedPeople.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-neutral-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busyMessage ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileArchive className="h-3.5 w-3.5" />
            )}
            <span>Download {downloadFormat.toUpperCase()} ZIP ({selectedPeople.length})</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMerged}
            disabled={Boolean(busyMessage) || selectedPeople.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Files className="h-3.5 w-3.5" />
            <span>Merged PDF</span>
          </button>

          <button
            type="button"
            onClick={onGoToMail}
            disabled={selectedPeople.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-lime-400/30 bg-lime-400/10 px-3.5 py-2 text-xs font-semibold text-lime-300 transition-colors hover:bg-lime-400/20 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Mail Selected</span>
          </button>
        </div>
      </div>

      {busyMessage && progress && (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
          <div className="flex items-center justify-between text-neutral-300 mb-1.5">
            <span>{busyMessage}</span>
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

      {/* Participants Table */}
      {filtered.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#111113]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.08] text-neutral-500 text-xs font-medium">
              <tr>
                <th className="py-3.5 pl-4 pr-3 w-8">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleAllFiltered}
                    aria-label="Select all visible participants"
                    className="h-4 w-4 rounded accent-lime-400 cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-3">Participant</th>
                <th className="py-3.5 px-3">Academic / Team</th>
                <th className="py-3.5 px-3">Certificate ID</th>
                <th className="py-3.5 px-3">Attendance</th>
                <th className="py-3.5 px-3">Mail Status</th>
                <th className="py-3.5 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((p) => {
                const checked = selectedIds.has(p.id);
                return (
                  <tr
                    key={p.id}
                    className={`transition-colors ${
                      checked ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"
                    }`}
                  >
                    <td className="py-3 pl-4 pr-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOne(p.id)}
                        aria-label={`Select ${p.name}`}
                        className="h-4 w-4 rounded accent-lime-400 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-white">{p.name}</p>
                      <p className="text-[11px] text-neutral-400">
                        {p.email || <span className="text-amber-400">No email</span>}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-neutral-300">
                      <p>
                        {[p.rollNo, p.branch, p.year ? `Yr ${p.year}` : ""]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </p>
                      {p.teamName && (
                        <p className="text-neutral-500">
                          {p.teamName} · {p.role}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-neutral-400">
                      {p.certificateId}
                    </td>
                    <td className="py-3 px-3">
                      {p.source === "event" ? (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            p.attended
                              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                              : "border-white/10 bg-white/5 text-neutral-400"
                          }`}
                        >
                          {p.attended ? "Present" : "Absent"}
                        </span>
                      ) : (
                        <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-[11px] text-blue-300">
                          {p.source.toUpperCase()}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {p.alreadyMailed ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Sent</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-neutral-500">Not sent</span>
                      )}
                    </td>
                    <td className="py-3 pl-3 pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onPreviewParticipantPdf(p)}
                          disabled={!pdfBytes}
                          title="Preview filled PDF"
                          aria-label={`Preview certificate for ${p.name}`}
                          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer disabled:opacity-40"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadOne(p)}
                          disabled={!pdfBytes}
                          title="Download PDF"
                          aria-label={`Download certificate for ${p.name}`}
                          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer disabled:opacity-40"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        {p.source !== "event" && (
                          <button
                            type="button"
                            onClick={() => onRemoveCustomParticipant(p.id)}
                            title="Remove custom participant"
                            aria-label={`Remove ${p.name}`}
                            className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyBlock
          icon={Users}
          title="No participants match"
          hint="Switch the attendance filter, clear your search, or import a CSV list."
        />
      )}
    </div>
  );
}
