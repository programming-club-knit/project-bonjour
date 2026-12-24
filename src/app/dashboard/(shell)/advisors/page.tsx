"use client";

import { useState } from "react";
import AdminAdvisorsView from "@/components/dashboard/AdminAdvisorsView";
import { ErrorBanner, ErrorBlock, LoadingBlock } from "@/components/dashboard/ListStates";
import { api, detailedErrorMessage, errorMessage } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import type { AdvisorInput, FacultyAdvisor } from "@/lib/types/admin";

export default function AdvisorsPage() {
  const { data, error, loading, reload } = useApi<{ advisors: FacultyAdvisor[] }>("/api/admin/advisors");
  const [actionError, setActionError] = useState<string | null>(null);

  const handleSave = async (input: AdvisorInput, id?: string) => {
    try {
      await api(id ? `/api/admin/advisors/${id}` : "/api/admin/advisors", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(input),
      });
      await reload();
      return null;
    } catch (e) {
      return detailedErrorMessage(e);
    }
  };

  const handleDelete = async (advisor: FacultyAdvisor) => {
    if (!window.confirm(`Delete ${advisor.name}? They will also leave the public Team page.`)) return;
    setActionError(null);
    try {
      await api(`/api/admin/advisors/${advisor.id}`, { method: "DELETE" });
      await reload();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };

  if (error && !data) return <ErrorBlock title="Couldn't load advisors" message={error} onRetry={reload} />;
  if (loading || !data) return <LoadingBlock label="Loading advisors…" />;

  return (
    <div className="space-y-4">
      {actionError && <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />}
      <AdminAdvisorsView advisors={data.advisors} onSave={handleSave} onDelete={handleDelete} />
    </div>
  );
}
