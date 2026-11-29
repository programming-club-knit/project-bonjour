"use client";

import { Suspense } from "react";
import CertificateStudio from "@/components/dashboard/certificates/CertificateStudio";
import { ErrorBlock, LoadingBlock } from "@/components/dashboard/ListStates";
import { selectedEventId, useAdminEvents } from "@/components/dashboard/useAdminEvents";
import { useUrlQuery } from "@/components/dashboard/useUrlQuery";

function CertificatesRoute() {
  const { events, error } = useAdminEvents();
  const { params, setQuery } = useUrlQuery();

  if (error) return <ErrorBlock title="Couldn't load events" message={error} />;
  if (!events) return <LoadingBlock label="Loading certificate studio…" />;

  const eventId = selectedEventId(events, params.get("event"));

  return (
    <CertificateStudio
      events={events}
      eventId={eventId}
      onChangeEvent={(id) => setQuery({ event: id })}
    />
  );
}

export default function CertificatesPage() {
  return (
    <Suspense fallback={null}>
      <CertificatesRoute />
    </Suspense>
  );
}
