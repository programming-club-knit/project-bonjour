"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Pencil, Plus, RefreshCw, Trash2, Trophy, X } from "lucide-react";
import { ErrorBanner, ErrorBlock, LoadingBlock } from "@/components/dashboard/ListStates";
import { Field, inputClass } from "@/components/dashboard/event-form/FormParts";
import StaggerList from "@/components/motion/StaggerList";
import { api, detailedErrorMessage, errorMessage } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import type {
  LeaderboardData,
  LeaderboardRow,
  LeaderboardSyncFailure,
  StudentInput,
} from "@/lib/types/admin";

type Job = "refresh" | "update";

const JOBS: { id: Job; title: string; description: string; button: string; busy: string; primary: boolean }[] = [
  {
    id: "refresh",
    title: "Refresh Leaderboard",
    description:
      "Fetch the latest ratings from every platform, store them, and re-rank everyone. This can take up to a minute.",
    button: "Refresh Now",
    busy: "Refreshing…",
    primary: true,
  },
  {
    id: "update",
    title: "Update Leaderboard",
    description: "Recalculate scores and rankings from the ratings that have already been fetched.",
    button: "Update Now",
    busy: "Updating…",
    primary: false,
  },
];

const people = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;

const syncedAt = (iso: string | null) =>
  iso
    ? `Synced ${new Date(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })}`
    : "Not synced yet";

/** A rating, or a dash when there's none. */
const shown = (n: number) => (n > 0 ? n : "—");

const HANDLES = [
  { key: "codeforcesId", label: "Codeforces username" },
  { key: "codechefId", label: "CodeChef username" },
  { key: "leetcodeId", label: "LeetCode username" },
] as const;

function StudentForm({
  student,
  onSaved,
  onClose,
}: {
  student: LeaderboardRow | null;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [v, setV] = useState<StudentInput>({
    firstName: student?.firstName ?? "",
    lastName: student?.lastName ?? "",
    branch: student?.branch ?? "",
    codeforcesId: student?.codeforcesId ?? "",
    codechefId: student?.codechefId ?? "",
    leetcodeId: student?.leetcodeId ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const input = (key: keyof StudentInput, label: string, required = false) => (
    <Field id={`lb-${key}`} label={label} required={required}>
      <input
        id={`lb-${key}`}
        type="text"
        maxLength={60}
        autoFocus={key === "firstName"}
        autoComplete="off"
        spellCheck={false}
        value={v[key]}
        onChange={(e) => setV((prev) => ({ ...prev, [key]: e.target.value }))}
        className={inputClass}
      />
    </Field>
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!v.firstName.trim()) {
      setError("First name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api(student ? `/api/admin/leaderboard/${student.id}` : "/api/admin/leaderboard", {
        method: student ? "PATCH" : "POST",
        body: JSON.stringify(v),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(detailedErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={student ? "Edit student" : "Add student"}
      onClick={() => !saving && onClose()}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md sm:items-center"
    >
      <form
        noValidate
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="relative w-full max-w-lg space-y-4 rounded-3xl border border-white/15 bg-[#111113] p-6 shadow-2xl sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Close form"
          className="absolute right-5 top-5 rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-white/5 hover:text-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
        <div>
          <h3 className="text-lg font-bold tracking-tight text-white">
            {student ? "Edit student" : "Add a student"}
          </h3>
          <p className="mt-1 text-xs text-neutral-400">
            Leave a username empty if they aren&apos;t on that site. Press Refresh Now afterwards to
            fetch their ratings.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {input("firstName", "First name", true)}
          {input("lastName", "Last name")}
        </div>
        {input("branch", "Branch")}
        {HANDLES.map((h) => (
          <div key={h.key}>{input(h.key, h.label)}</div>
        ))}
        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-neutral-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving…" : student ? "Save changes" : "Add student"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AdminLeaderboardView() {
  const { data, error, loading, reload } = useApi<LeaderboardData>("/api/admin/leaderboard");
  const [running, setRunning] = useState<Job | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [failures, setFailures] = useState<LeaderboardSyncFailure[]>([]);
  // `undefined` = closed, `null` = adding, a row = editing it.
  const [editing, setEditing] = useState<LeaderboardRow | null | undefined>(undefined);

  const run = async (job: Job) => {
    setRunning(job);
    setNotice(null);
    setActionError(null);
    setFailures([]);
    try {
      if (job === "refresh") {
        const res = await api<{ students: number; failures: LeaderboardSyncFailure[] }>(
          "/api/admin/leaderboard/refresh",
          { method: "POST" }
        );
        setFailures(res.failures);
        setNotice(
          res.failures.length
            ? `Refreshed ${people(res.students)}. Some ratings couldn't be fetched, listed below.`
            : `Refreshed ${people(res.students)}.`
        );
      } else {
        const res = await api<{ ranked: number }>("/api/admin/leaderboard", { method: "PUT" });
        setNotice(
          res.ranked
            ? `Re-ranked ${people(res.ranked)}.`
            : "There are no ratings yet. Press Refresh Now to fetch them first."
        );
      }
      await reload();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setRunning(null);
    }
  };

  const handleDelete = async (row: LeaderboardRow) => {
    const name = `${row.firstName} ${row.lastName}`.trim();
    if (!window.confirm(`Remove ${name} and their ratings from the leaderboard?`)) return;
    setActionError(null);
    try {
      await api(`/api/admin/leaderboard/${row.id}`, { method: "DELETE" });
      await reload();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };

  if (error && !data) return <ErrorBlock title="Couldn't load the leaderboard" message={error} onRetry={reload} />;
  if (loading || !data) return <LoadingBlock label="Loading leaderboard…" />;

  return (
    <>
      <StaggerList className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {JOBS.map((job) => (
            <div
              key={job.id}
              className="p-6 rounded-2xl bg-[#111113] border border-white/10 hover:border-white/20 transition-all flex flex-col"
            >
              <h3 className="text-base font-bold text-white tracking-tight">{job.title}</h3>
              <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed flex-1">{job.description}</p>
              <button
                type="button"
                onClick={() => run(job.id)}
                disabled={running !== null || data.rows.length === 0}
                className={`mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  job.primary
                    ? "bg-white hover:bg-neutral-200 text-black shadow-md"
                    : "bg-white/5 hover:bg-white/10 border border-white/10 text-white"
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${running === job.id ? "animate-spin" : ""}`} />
                <span>{running === job.id ? job.busy : job.button}</span>
              </button>
            </div>
          ))}
        </div>

        {(actionError || notice) && (
          <div className="space-y-3">
            {actionError && <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />}
            {notice && (
              <div
                role="status"
                className={`flex items-start gap-2 px-4 py-3 rounded-xl border text-xs ${
                  failures.length
                    ? "bg-amber-500/10 border-amber-500/20 text-amber-300"
                    : "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p>{notice}</p>
                  {failures.length > 0 && (
                    <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-amber-200/80">
                      {failures.map((f) => (
                        <li key={`${f.student}-${f.platform}`}>
                          {f.student}, {f.platform}: {f.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {data.platforms.map((p) => (
            <div key={p.id} className="px-4 py-3.5 rounded-2xl bg-[#111113] border border-white/10">
              <dt className="text-sm font-semibold text-white">{p.name}</dt>
              <dd className="mt-0.5 text-xs text-neutral-400">{people(p.tracked)} tracked</dd>
              <dd className="mt-0.5 text-[11px] text-neutral-500">{syncedAt(p.lastSyncedAt)}</dd>
            </div>
          ))}
        </dl>

        <div>
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-neutral-400">{people(data.rows.length)} on the leaderboard</p>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-md transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Student</span>
            </button>
          </div>

          {data.rows.length === 0 ? (
            <div className="py-16 text-center">
              <Trophy className="w-8 h-8 text-neutral-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-white">Nobody is on the leaderboard yet</p>
              <p className="text-xs text-neutral-400 mt-1">
                Add students with their coding usernames, then refresh to rank them.
              </p>
            </div>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] text-neutral-500 font-medium">
                  <tr>
                    <th className="py-3.5 pr-4 font-medium">Rank</th>
                    <th className="py-3.5 px-4 font-medium">Student</th>
                    <th className="py-3.5 px-4 text-right font-medium">Codeforces</th>
                    <th className="py-3.5 px-4 text-right font-medium">CodeChef</th>
                    <th className="py-3.5 px-4 text-right font-medium">LeetCode</th>
                    <th className="py-3.5 px-4 text-right font-medium">Solved</th>
                    <th className="py-3.5 px-4 text-right font-medium">Score</th>
                    <th className="py-3.5 pl-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {data.rows.map((row) => {
                    const name = `${row.firstName} ${row.lastName}`.trim();
                    return (
                      <tr key={row.id} className="text-neutral-300 hover:bg-white/[0.02] transition-colors">
                        <td className="py-3.5 pr-4 font-semibold text-white">{row.rank ?? "—"}</td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-semibold text-white">{name}</span>
                          {row.branch && <span className="ml-2 text-neutral-500">{row.branch}</span>}
                        </td>
                        <td className="py-3.5 px-4 text-right">{shown(row.codeforces)}</td>
                        <td className="py-3.5 px-4 text-right">{shown(row.codechef)}</td>
                        <td className="py-3.5 px-4 text-right">{shown(row.leetcode)}</td>
                        <td className="py-3.5 px-4 text-right">{shown(row.problemsSolved)}</td>
                        <td className="py-3.5 px-4 text-right font-semibold text-white">{row.score.toFixed(2)}</td>
                        <td className="py-3.5 pl-4">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setEditing(row)}
                              aria-label={`Edit ${name}`}
                              className="p-1.5 text-neutral-500 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(row)}
                              aria-label={`Remove ${name}`}
                              className="p-1.5 text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </StaggerList>

      {editing !== undefined && (
        <StudentForm
          key={editing?.id ?? "new"}
          student={editing}
          onSaved={reload}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
