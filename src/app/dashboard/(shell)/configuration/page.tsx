"use client";

import MailProvidersPanel from "@/components/dashboard/mail/MailProvidersPanel";
import { useAdminDashboard } from "@/context/AdminDashboardContext";

export default function ConfigurationPage() {
  const { currentUser } = useAdminDashboard();
  return <MailProvidersPanel defaultTestEmail={currentUser.email} />;
}
