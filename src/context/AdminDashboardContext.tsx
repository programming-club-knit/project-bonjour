"use client";

import React, { createContext, useContext, useState } from "react";
import type { SessionUser } from "@/lib/auth/types";
import type { DashboardRole } from "@/lib/dashboard";

interface AdminDashboardContextType {
  /** The signed-in user. */
  currentUser: SessionUser;
  /**
   * The role the dashboard is currently showing. Starts as the user's real
   * role; admins may switch it to preview what lower roles see. The API always
   * checks the real role.
   */
  role: DashboardRole;
  setRole: (role: DashboardRole) => void;
}

const AdminDashboardContext = createContext<AdminDashboardContextType | undefined>(
  undefined
);

export function AdminDashboardProvider({
  children,
  user,
}: {
  children: React.ReactNode;
  user: SessionUser;
}) {
  const [role, setRole] = useState<DashboardRole>(user.role);

  return (
    <AdminDashboardContext.Provider value={{ currentUser: user, role, setRole }}>
      {children}
    </AdminDashboardContext.Provider>
  );
}

export function useAdminDashboard() {
  const context = useContext(AdminDashboardContext);
  if (!context) {
    throw new Error("useAdminDashboard must be used within an AdminDashboardProvider");
  }
  return context;
}
