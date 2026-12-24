"use client";

import { Suspense, useEffect, useState } from "react";
import AdminMediaView from "@/components/dashboard/AdminMediaView";
import { ErrorBanner, ErrorBlock, LoadingBlock } from "@/components/dashboard/ListStates";
import { useUrlQuery } from "@/components/dashboard/useUrlQuery";
import { useAdminDashboard } from "@/context/AdminDashboardContext";
import { api, detailedErrorMessage, errorMessage } from "@/lib/api-client";
import { uploadImage } from "@/lib/upload-client";
import { useApi } from "@/lib/use-api";
import type { MediaItem, PageInfo } from "@/lib/types/admin";

interface MediaResponse extends PageInfo {
  media: MediaItem[];
}

function MediaRoute() {
  const { role } = useAdminDashboard();
  const { page, setQuery } = useUrlQuery();
  const { data, isPrevious, error, loading, refreshing, reload } = useApi<MediaResponse>(
    `/api/admin/media?page=${page}`
  );
  const [actionError, setActionError] = useState<string | null>(null);

  // Deleting the last item on the last page clamps to the one before; keep the URL in step.
  useEffect(() => {
    if (data && !isPrevious && data.page !== page) setQuery({ page: data.page });
  }, [data, isPrevious, page, setQuery]);

  /** Resolves to an error message, or null once the item is in the library. */
  const handleAdd = async (file: File, title: string, description: string) => {
    try {
      const imageUrl = await uploadImage(file);
      await api("/api/admin/media", {
        method: "POST",
        body: JSON.stringify({ title, description, imageUrl }),
      });
      if (page !== 1) setQuery({ page: 1 }); // the newest item is on the first page
      else await reload();
      return null;
    } catch (e) {
      return detailedErrorMessage(e);
    }
  };

  const handleDelete = async (item: MediaItem) => {
    if (!window.confirm(`Delete "${item.title}" from the media library?`)) return;
    setActionError(null);
    try {
      await api(`/api/admin/media/${item.id}`, { method: "DELETE" });
      await reload();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };

  if (error && !data) return <ErrorBlock title="Couldn't load media" message={error} onRetry={reload} />;
  if (loading || !data) return <LoadingBlock label="Loading media…" />;

  return (
    <div className="space-y-4">
      {actionError && <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />}
      <AdminMediaView
        media={data.media}
        pageInfo={data}
        loading={refreshing}
        canManage={role !== "normal"}
        onAdd={handleAdd}
        onDelete={handleDelete}
        onPageChange={(next) => setQuery({ page: next })}
      />
    </div>
  );
}

// useSearchParams needs a Suspense boundary above it.
export default function MediaPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading media…" />}>
      <MediaRoute />
    </Suspense>
  );
}
