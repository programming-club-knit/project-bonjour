"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Save } from "lucide-react";
import { ErrorBanner, ErrorBlock, LoadingBlock } from "@/components/dashboard/ListStates";
import { Field, describe, inputClass } from "@/components/dashboard/event-form/FormParts";
import StaggerList from "@/components/motion/StaggerList";
import { useAdminDashboard } from "@/context/AdminDashboardContext";
import { ApiError, api, errorMessage } from "@/lib/api-client";
import { updateSessionUser } from "@/lib/auth/client-session";
import type { SessionUser } from "@/lib/auth/types";
import type { OwnProfile } from "@/lib/types/admin";
import { fetchInto, useApi } from "@/lib/use-api";

const URL = "/api/auth/profile";

export default function AdminProfileView() {
  const { data, error, loading, reload } = useApi<{ profile: OwnProfile }>(URL);

  if (error && !data) return <ErrorBlock title="Couldn't load your profile" message={error} onRetry={reload} />;
  if (loading || !data) return <LoadingBlock label="Loading your profile…" />;
  return <ProfileForm profile={data.profile} />;
}

function ProfileForm({ profile }: { profile: OwnProfile }) {
  const router = useRouter();
  const { currentUser } = useAdminDashboard();
  const [v, setV] = useState(profile);
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const emailChanged = v.email.trim().toLowerCase() !== profile.email.toLowerCase();
  const needsPassword = emailChanged || newPassword !== "";
  const dirty = newPassword !== "" || JSON.stringify(v) !== JSON.stringify(profile);

  const set = (key: keyof OwnProfile, value: string) => {
    setV((prev) => ({ ...prev, [key]: value }));
    setSaved(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaved(null);
    setError(null);
    if (newPassword !== repeatPassword) {
      setErrors({ repeatPassword: "The two passwords don't match." });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const res = await api<{ message: string; user: SessionUser }>(URL, {
        method: "PATCH",
        body: JSON.stringify({ ...v, newPassword, currentPassword }),
      });
      await fetchInto(URL);
      setV((prev) => ({
        ...prev,
        firstName: res.user.firstName,
        lastName: res.user.lastName,
        email: res.user.email,
      }));
      setNewPassword("");
      setRepeatPassword("");
      setCurrentPassword("");
      setSaved(res.message);
      updateSessionUser(res.user); // the site's navbar
      router.refresh(); // the dashboard's own copy of who you are
    } catch (err) {
      setError(errorMessage(err));
      setErrors(err instanceof ApiError && err.errors ? err.errors : {});
    } finally {
      setSaving(false);
    }
  };

  const text = (
    key: keyof OwnProfile,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}
  ) => (
    <Field id={`pf-${key}`} label={label} required error={errors[key]}>
      <input
        {...describe(`pf-${key}`, { error: errors[key] })}
        type="text"
        value={v[key]}
        onChange={(e) => set(key, e.target.value)}
        className={inputClass}
        {...props}
      />
    </Field>
  );

  const password = (
    key: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string,
    hint?: string
  ) => (
    <Field id={`pf-${key}`} label={label} hint={hint} error={errors[key]}>
      <input
        {...describe(`pf-${key}`, { hint: Boolean(hint), error: errors[key] })}
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setSaved(null);
        }}
        className={inputClass}
      />
    </Field>
  );

  return (
    <StaggerList className="space-y-8 max-w-4xl">
      <div className="p-6 sm:p-8 rounded-2xl bg-[#111113] border border-white/15 shadow-xl flex items-center gap-5">
        <div
          className="w-16 h-16 bg-neutral-800 border border-white/20 flex items-center justify-center text-xl font-semibold text-white shrink-0 select-none"
          aria-hidden="true"
        >
          {`${currentUser.firstName[0] ?? ""}${currentUser.lastName[0] ?? ""}`.toUpperCase()}
        </div>
        <div className="min-w-0">
          <h2 className="text-2xl font-bold text-white tracking-tight truncate">
            {currentUser.firstName} {currentUser.lastName}
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            <span className="capitalize">{currentUser.role}</span> · @{currentUser.username}
            {currentUser.post && ` · ${currentUser.post}`}
            {currentUser.batch && ` · Batch of ${currentUser.batch}`}
          </p>
        </div>
      </div>

      <form
        noValidate
        onSubmit={handleSave}
        className="p-6 sm:p-8 rounded-2xl bg-[#111113] border border-white/10 space-y-8"
      >
        <section className="space-y-4">
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">Your details</h3>
            <p className="mt-1 text-xs text-neutral-400">
              Your role, batch and post are set by an admin on the Users tab.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {text("firstName", "First name", { autoComplete: "given-name", maxLength: 50 })}
            {text("lastName", "Last name", { autoComplete: "family-name", maxLength: 50 })}
            {text("email", "Email", { type: "email", autoComplete: "email" })}
            {text("mobile", "Mobile number", { type: "tel", autoComplete: "tel" })}
          </div>
        </section>

        <section className="space-y-4 border-t border-white/[0.08] pt-6">
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">Change password</h3>
            <p className="mt-1 text-xs text-neutral-400">
              Leave empty to keep your password. Changing it signs out your other devices.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {password("newPassword", "New password", newPassword, setNewPassword, "new-password", "At least 8 characters.")}
            {password("repeatPassword", "Repeat new password", repeatPassword, setRepeatPassword, "new-password")}
          </div>
        </section>

        {needsPassword && (
          <div className="border-t border-white/[0.08] pt-6 sm:max-w-[calc(50%-0.5rem)]">
            {password(
              "currentPassword",
              "Current password",
              currentPassword,
              setCurrentPassword,
              "current-password",
              "Needed to change your email or password."
            )}
          </div>
        )}

        <div className="space-y-4 border-t border-white/[0.08] pt-6">
          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
          {saved && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-400"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {saved}
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !dirty}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? "Saving…" : "Save changes"}</span>
            </button>
          </div>
        </div>
      </form>
    </StaggerList>
  );
}
