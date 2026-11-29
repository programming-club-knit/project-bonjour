"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Settings } from "lucide-react";
import AdminMailView, {
  MAIL_STATUS_FILTERS,
  MAIL_TYPE_FILTERS,
  TYPE_VALUE,
  type MailStatusFilter,
  type MailTypeFilter,
} from "@/components/dashboard/AdminMailView";
import EventSelect from "@/components/dashboard/EventSelect";
import { ErrorBanner, ErrorBlock, LoadingBlock } from "@/components/dashboard/ListStates";
import PillTabs from "@/components/dashboard/PillTabs";
import EmailTemplatesPanel from "@/components/dashboard/mail/EmailTemplatesPanel";
import SendEventMailPanel from "@/components/dashboard/mail/SendEventMailPanel";
import { selectedEventId, useAdminEvents } from "@/components/dashboard/useAdminEvents";
import { useDebouncedSearch } from "@/components/dashboard/useDebouncedSearch";
import { useUrlQuery } from "@/components/dashboard/useUrlQuery";
import { useAdminDashboard } from "@/context/AdminDashboardContext";
import { api, errorMessage } from "@/lib/api-client";
import type { MailerStatusView } from "@/lib/mail/types";
import type { MailLogRow, MailSummary, PageInfo } from "@/lib/types/admin";

interface MailLogsResponse extends PageInfo {
  logs: MailLogRow[];
  summary: MailSummary;
}

type MailTab = "Delivery Logs" | "Send Event Mail" | "Email Templates";

function MailRoute() {
  const { role } = useAdminDashboard();
  const { events, error: eventsError } = useAdminEvents();
  const { params, page, setQuery } = useUrlQuery();

  const isAdmin = role === "admin";
  const tabParam = params.get("tab");
  const activeTab: MailTab =
    tabParam === "templates"
      ? "Email Templates"
      : tabParam === "compose"
        ? "Send Event Mail"
        : "Delivery Logs";

  const availableTabs: MailTab[] = [
    "Delivery Logs",
    "Send Event Mail",
    "Email Templates",
  ];

  const eventId = events ? selectedEventId(events, params.get("event")) : "";
  const q = params.get("q") ?? "";
  const typeFilter: MailTypeFilter =
    MAIL_TYPE_FILTERS.find((f) => f !== "All" && TYPE_VALUE[f] === params.get("type")) ?? "All";
  const statusFilter: MailStatusFilter =
    MAIL_STATUS_FILTERS.find((f) => f.toLowerCase() === params.get("status")) ?? "All";

  const [mailerStatus, setMailerStatus] = useState<MailerStatusView | null>(null);
  const [data, setData] = useState<MailLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const commitSearch = useCallback(
    (value: string) => setQuery({ q: value, page: null }),
    [setQuery]
  );
  const [searchInput, setSearchInput] = useDebouncedSearch(q, commitSearch);

  useEffect(() => {
    let cancelled = false;
    api<MailerStatusView>("/api/admin/certificates/mail-status")
      .then((res) => {
        if (!cancelled) setMailerStatus(res);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshLogs = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setLoadError(null);
    const query = new URLSearchParams({ page: String(page) });
    if (q) query.set("q", q);
    if (typeFilter !== "All") query.set("type", TYPE_VALUE[typeFilter]);
    if (statusFilter !== "All") query.set("status", statusFilter.toLowerCase());
    try {
      const result = await api<MailLogsResponse>(`/api/admin/events/${eventId}/mail-logs?${query}`);
      setData(result);
      if (result.page !== page) setQuery({ page: result.page });
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [eventId, page, q, typeFilter, statusFilter, setQuery]);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    const query = new URLSearchParams({ page: String(page) });
    if (q) query.set("q", q);
    if (typeFilter !== "All") query.set("type", TYPE_VALUE[typeFilter]);
    if (statusFilter !== "All") query.set("status", statusFilter.toLowerCase());

    api<MailLogsResponse>(`/api/admin/events/${eventId}/mail-logs?${query}`)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setLoadError(null);
        if (result.page !== page) setQuery({ page: result.page });
      })
      .catch((e) => {
        if (!cancelled) setLoadError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [eventId, page, q, typeFilter, statusFilter, setQuery]);

  const handleResend = async (log: MailLogRow) => {
    setActionError(null);
    setResendingId(log.id);
    try {
      await api(`/api/admin/mail/logs/${log.id}/resend`, { method: "POST" });
      await refreshLogs();
    } catch (e) {
      setActionError(errorMessage(e));
      await refreshLogs();
    } finally {
      setResendingId(null);
    }
  };

  const setTab = (next: MailTab) => {
    setQuery({
      tab:
        next === "Email Templates"
          ? "templates"
          : next === "Send Event Mail"
            ? "compose"
            : null,
    });
  };

  if (eventsError) return <ErrorBlock title="Couldn't load events" message={eventsError} />;
  if (!events) return <LoadingBlock label="Loading mail workspace…" />;

  return (
    <div className="space-y-6">
      {/* Top Bar: Sub-tabs + Active Provider Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PillTabs
          label="Mail management sections"
          options={availableTabs}
          value={activeTab}
          onChange={setTab}
        />

        {mailerStatus && (
          <div className="flex items-center gap-2">
            {mailerStatus.configured ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  Active: <strong className="text-white">{mailerStatus.providerLabel}</strong>
                </span>
              </span>
            ) : (
              isAdmin && (
                <Link
                  href="/dashboard/configuration"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>Configure Mail Provider</span>
                </Link>
              )
            )}
          </div>
        )}
      </div>

      {activeTab === "Email Templates" ? (
        <EmailTemplatesPanel />
      ) : events.length === 0 ? (
        <ErrorBlock
          title="No events yet"
          message="Create an event first to send event emails or inspect delivery logs."
        />
      ) : (
        <div className="space-y-5">
          <EventSelect
            events={events}
            value={eventId}
            onChange={(id) => setQuery({ event: id, page: null, q: null, type: null, status: null })}
          />

          {activeTab === "Send Event Mail" ? (
            <SendEventMailPanel
              key={eventId}
              eventId={eventId}
              mailerStatus={mailerStatus}
              onSentComplete={refreshLogs}
            />
          ) : (
            <>
              {actionError && (
                <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
              )}

              {loadError && !data ? (
                <ErrorBlock
                  title="Couldn't load email logs"
                  message={loadError}
                  onRetry={refreshLogs}
                />
              ) : !data ? (
                <LoadingBlock label="Loading email logs…" />
              ) : (
                <>
                  {loadError && (
                    <ErrorBanner message={loadError} onDismiss={() => setLoadError(null)} />
                  )}
                  <AdminMailView
                    logs={data.logs}
                    summary={data.summary}
                    pageInfo={data}
                    loading={loading}
                    search={searchInput}
                    onSearchChange={setSearchInput}
                    typeFilter={typeFilter}
                    onTypeFilterChange={(f) =>
                      setQuery({ type: f === "All" ? null : TYPE_VALUE[f], page: null })
                    }
                    statusFilter={statusFilter}
                    onStatusFilterChange={(f) =>
                      setQuery({ status: f === "All" ? null : f.toLowerCase(), page: null })
                    }
                    onPageChange={(n) => setQuery({ page: n })}
                    resendingId={resendingId}
                    onResend={handleResend}
                  />
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function MailPage() {
  // useSearchParams needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <MailRoute />
    </Suspense>
  );
}
