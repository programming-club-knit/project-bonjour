"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Save,
  Send,
  ShieldCheck,
  Zap,
} from "lucide-react";
import Dropdown from "@/components/ui/dropdown";
import { ErrorBanner, LoadingBlock } from "@/components/dashboard/ListStates";
import { api, detailedErrorMessage, errorMessage } from "@/lib/api-client";
import {
  AWS_SES_REGIONS,
  MAIL_PROVIDERS,
  MAIL_PROVIDER_LABELS,
  type MailConfigView,
  type MailerStatusView,
  type MailProvider,
  type SesAuthMode,
} from "@/lib/mail/types";

interface MailProvidersPanelProps {
  defaultTestEmail: string;
  onStatusChanged?: (status: MailerStatusView) => void;
}

const PROVIDER_META: Record<
  MailProvider,
  { tagline: string; badge: string }
> = {
  resend: {
    tagline: "Modern developer email API with fast REST delivery",
    badge: "RESEND API",
  },
  brevo: {
    tagline: "Transactional SMTP & API (formerly Sendinblue) with generous free tier",
    badge: "BREVO V3 API",
  },
  ses: {
    tagline: "High-volume AWS Simple Email Service via IAM Keys or SES SMTP",
    badge: "AWS SES",
  },
};

export default function MailProvidersPanel({
  defaultTestEmail,
  onStatusChanged,
}: MailProvidersPanelProps) {
  const [config, setConfig] = useState<MailConfigView | null>(null);
  const [status, setStatus] = useState<MailerStatusView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editingProvider, setEditingProvider] = useState<MailProvider>("resend");
  const [activeProvider, setActiveProvider] = useState<MailProvider | null>("resend");
  const [fromName, setFromName] = useState("PTSC");
  const [fromEmail, setFromEmail] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [sendRegistrationEmails, setSendRegistrationEmails] = useState(true);

  // Resend
  const [resendKey, setResendKey] = useState("");
  const [resendFrom, setResendFrom] = useState("");
  const [showResendKey, setShowResendKey] = useState(false);

  // Brevo
  const [brevoKey, setBrevoKey] = useState("");
  const [brevoFrom, setBrevoFrom] = useState("");
  const [showBrevoKey, setShowBrevoKey] = useState(false);

  // Amazon SES
  const [sesAuthMode, setSesAuthMode] = useState<SesAuthMode>("iam");
  const [sesRegion, setSesRegion] = useState("ap-south-1");
  const [sesAccessKeyId, setSesAccessKeyId] = useState("");
  const [sesSecretKey, setSesSecretKey] = useState("");
  const [sesSmtpUser, setSesSmtpUser] = useState("");
  const [sesSmtpPass, setSesSmtpPass] = useState("");
  const [sesFrom, setSesFrom] = useState("");
  const [showSesSecret, setShowSesSecret] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState(defaultTestEmail);
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const hydrateForm = (cfg: MailConfigView) => {
    setConfig(cfg);
    setActiveProvider(cfg.activeProvider);
    setFromName(cfg.fromName || "PTSC");
    setFromEmail(cfg.fromEmail || "");
    setReplyTo(cfg.replyTo || "");
    setSendRegistrationEmails(cfg.sendRegistrationEmails);

    setResendFrom(cfg.resend.fromEmail || "");
    setResendKey("");
    setBrevoFrom(cfg.brevo.fromEmail || "");
    setBrevoKey("");

    setSesAuthMode(cfg.ses.authMode);
    setSesRegion(cfg.ses.region || "ap-south-1");
    setSesAccessKeyId(cfg.ses.accessKeyId || "");
    setSesSecretKey("");
    setSesSmtpUser(cfg.ses.smtpUser || "");
    setSesSmtpPass("");
    setSesFrom(cfg.ses.fromEmail || "");
  };

  useEffect(() => {
    let cancelled = false;
    api<{ config: MailConfigView; status: MailerStatusView }>("/api/admin/mail/config")
      .then((res) => {
        if (cancelled) return;
        hydrateForm(res.config);
        // Open on the provider in use. Later saves stay on the one being edited.
        if (res.config.activeProvider) setEditingProvider(res.config.activeProvider);
        setStatus(res.status);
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
  }, []);

  /** Resolves to true once saved; a failure is shown and resolves to false. */
  const handleSave = async (overrideActive?: MailProvider | null): Promise<boolean> => {
    setSaving(true);
    setBanner(null);
    const nextActive = overrideActive !== undefined ? overrideActive : activeProvider;

    try {
      const res = await api<{
        message: string;
        config: MailConfigView;
        status: MailerStatusView;
      }>("/api/admin/mail/config", {
        method: "PUT",
        body: JSON.stringify({
          activeProvider: nextActive,
          fromName: fromName.trim() || "PTSC",
          fromEmail: fromEmail.trim(),
          replyTo: replyTo.trim(),
          sendRegistrationEmails,
          resend: {
            ...(resendKey.trim() ? { apiKey: resendKey.trim() } : {}),
            fromEmail: resendFrom.trim(),
          },
          brevo: {
            ...(brevoKey.trim() ? { apiKey: brevoKey.trim() } : {}),
            fromEmail: brevoFrom.trim(),
          },
          ses: {
            authMode: sesAuthMode,
            region: sesRegion,
            accessKeyId: sesAccessKeyId.trim(),
            ...(sesSecretKey.trim() ? { secretAccessKey: sesSecretKey.trim() } : {}),
            smtpUser: sesSmtpUser.trim(),
            ...(sesSmtpPass.trim() ? { smtpPass: sesSmtpPass.trim() } : {}),
            fromEmail: sesFrom.trim(),
          },
        }),
      });

      hydrateForm(res.config);
      setStatus(res.status);
      onStatusChanged?.(res.status);
      setBanner({
        tone: "ok",
        text: nextActive
          ? `Saved! Active mail service: ${MAIL_PROVIDER_LABELS[nextActive]}.`
          : "Saved mail settings.",
      });
      return true;
    } catch (e) {
      setBanner({ tone: "err", text: detailedErrorMessage(e) });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleClearSecret = async (provider: MailProvider) => {
    if (!window.confirm(`Remove saved credentials for ${MAIL_PROVIDER_LABELS[provider]}?`)) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await api<{
        config: MailConfigView;
        status: MailerStatusView;
      }>("/api/admin/mail/config", {
        method: "PUT",
        body: JSON.stringify({
          activeProvider,
          fromName,
          fromEmail,
          replyTo,
          sendRegistrationEmails,
          ...(provider === "resend" ? { resend: { clearApiKey: true, fromEmail: resendFrom } } : {}),
          ...(provider === "brevo" ? { brevo: { clearApiKey: true, fromEmail: brevoFrom } } : {}),
          ...(provider === "ses"
            ? {
                ses: {
                  clearSecretAccessKey: true,
                  clearSmtpPass: true,
                  authMode: sesAuthMode,
                  region: sesRegion,
                  accessKeyId: sesAccessKeyId,
                  smtpUser: sesSmtpUser,
                  fromEmail: sesFrom,
                },
              }
            : {}),
        }),
      });
      hydrateForm(res.config);
      setStatus(res.status);
      onStatusChanged?.(res.status);
      setBanner({ tone: "ok", text: `Cleared ${MAIL_PROVIDER_LABELS[provider]} credentials.` });
    } catch (e) {
      setBanner({ tone: "err", text: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testEmail.trim() || !testEmail.includes("@")) {
      setBanner({ tone: "err", text: "Enter a valid email address to test." });
      return;
    }
    setTesting(true);
    setBanner(null);
    try {
      // Save any pending edits first before testing the selected provider.
      if (!(await handleSave())) return; // its own message says what to fix
      const res = await api<{ message: string }>("/api/admin/mail/test", {
        method: "POST",
        body: JSON.stringify({ to: testEmail.trim(), provider: editingProvider }),
      });
      setBanner({ tone: "ok", text: res.message });
    } catch (e) {
      setBanner({ tone: "err", text: errorMessage(e) });
    } finally {
      setTesting(false);
    }
  };

  if (loading) return <LoadingBlock label="Loading mail provider settings…" />;
  if (loadError) return <ErrorBanner message={loadError} onDismiss={() => setLoadError(null)} />;
  if (!config) return null;

  return (
    <div className="space-y-6">
      {/* Current Status */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-xs ${
          status?.configured
            ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
            : "border-amber-500/20 bg-amber-500/10 text-amber-200"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            {status?.configured ? (
              <>
                App-wide mail is active via{" "}
                <strong className="text-white">{status.providerLabel}</strong> ({status.from}).
              </>
            ) : (
              "No active mail provider configured yet. Pick a provider below, enter credentials, and click Save."
            )}
          </span>
        </div>
        <span className="text-[11px] opacity-80">
          Credentials are encrypted at rest with AES-256-GCM
        </span>
      </div>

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
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. Provider Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {MAIL_PROVIDERS.map((p) => {
          const isActive = activeProvider === p;
          const isEditing = editingProvider === p;
          const isConfigured = config[p].configured;
          const meta = PROVIDER_META[p];

          return (
            <div
              key={p}
              onClick={() => setEditingProvider(p)}
              className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-all cursor-pointer ${
                isEditing
                  ? "border-lime-400/50 bg-lime-400/[0.06]"
                  : "border-white/10 bg-[#111113] hover:border-white/25"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-semibold text-neutral-300">
                    {meta.badge}
                  </span>
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Active
                    </span>
                  ) : isConfigured ? (
                    <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] text-neutral-300">
                      Ready
                    </span>
                  ) : (
                    <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-[10px] text-neutral-500">
                      Not configured
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-white">
                  {MAIL_PROVIDER_LABELS[p]}
                </h3>
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  {meta.tagline}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingProvider(p);
                  }}
                  className="text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer"
                >
                  {isEditing ? "Editing below" : "Configure"}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingProvider(p);
                    void handleSave(p);
                  }}
                  disabled={saving}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-white text-black hover:bg-neutral-200"
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  <span>{isActive ? "In Use" : "Use This"}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Global Sender Identity + Provider Credentials */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Global Sender & Behavior */}
        <div className="lg:col-span-5 space-y-4 rounded-2xl border border-white/10 bg-[#111113] p-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Mail className="h-4 w-4 text-neutral-400" />
            <span>Sender Identity &amp; Automation</span>
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                From Name
              </label>
              <input
                type="text"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="PTSC"
                className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Default From Email
              </label>
              <input
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="noreply@yourdomain.com"
                className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-neutral-500">
                Must be a verified domain/sender in the active provider.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Reply-To Email (optional)
              </label>
              <input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="club@yourdomain.com"
                className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
              />
            </div>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs text-neutral-300 cursor-pointer">
              <div>
                <p className="font-medium text-white">Registration Confirmation Emails</p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Automatically send confirmation emails when participants register for an event.
                </p>
              </div>
              <input
                type="checkbox"
                checked={sendRegistrationEmails}
                onChange={(e) => setSendRegistrationEmails(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-lime-400 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Selected Provider Credentials */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-5 rounded-2xl border border-white/10 bg-[#111113] p-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {MAIL_PROVIDER_LABELS[editingProvider]} Settings
                </h3>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Leave saved key fields blank to keep your existing encrypted credentials.
                </p>
              </div>
              {config[editingProvider].configured && (
                <button
                  type="button"
                  onClick={() => handleClearSecret(editingProvider)}
                  disabled={saving}
                  className="text-[11px] text-red-400 hover:underline cursor-pointer"
                >
                  Clear credentials
                </button>
              )}
            </div>

            {editingProvider === "resend" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                    Resend API Key{" "}
                    {config.resend.hasApiKey && (
                      <span className="font-mono text-emerald-400">
                        (Saved: {config.resend.apiKeyHint})
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showResendKey ? "text" : "password"}
                      value={resendKey}
                      onChange={(e) => setResendKey(e.target.value)}
                      placeholder={
                        config.resend.hasApiKey
                          ? "Enter new key to replace existing…"
                          : "re_xxxxxxxxxxxxxxxxx"
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 pr-10 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResendKey((v) => !v)}
                      aria-label="Toggle API key visibility"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                    >
                      {showResendKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                    Resend From Email Override (optional)
                  </label>
                  <input
                    type="email"
                    value={resendFrom}
                    onChange={(e) => setResendFrom(e.target.value)}
                    placeholder={fromEmail || "onboarding@resend.dev"}
                    className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {editingProvider === "brevo" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                    Brevo API Key (v3){" "}
                    {config.brevo.hasApiKey && (
                      <span className="font-mono text-emerald-400">
                        (Saved: {config.brevo.apiKeyHint})
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showBrevoKey ? "text" : "password"}
                      value={brevoKey}
                      onChange={(e) => setBrevoKey(e.target.value)}
                      placeholder={
                        config.brevo.hasApiKey
                          ? "Enter new key to replace existing…"
                          : "xkeysib-xxxxxxxxxxxxxxxxx"
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 pr-10 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowBrevoKey((v) => !v)}
                      aria-label="Toggle API key visibility"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                    >
                      {showBrevoKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                    Brevo From Email Override (optional)
                  </label>
                  <input
                    type="email"
                    value={brevoFrom}
                    onChange={(e) => setBrevoFrom(e.target.value)}
                    placeholder={fromEmail || "club@yourdomain.com"}
                    className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {editingProvider === "ses" && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                      AWS Region
                    </label>
                    <Dropdown
                      size="sm"
                      value={sesRegion}
                      onChange={setSesRegion}
                      options={AWS_SES_REGIONS.map((r) => ({ value: r.value, label: r.label }))}
                      aria-label="AWS SES Region"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                      Authentication Mode
                    </label>
                    <div className="grid grid-cols-2 rounded-xl border border-white/10 bg-[#18181b] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setSesAuthMode("iam")}
                        className={`rounded-lg py-1.5 font-medium cursor-pointer ${
                          sesAuthMode === "iam"
                            ? "bg-white/15 text-white"
                            : "text-neutral-400 hover:text-white"
                        }`}
                      >
                        IAM Keys (API)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSesAuthMode("smtp")}
                        className={`rounded-lg py-1.5 font-medium cursor-pointer ${
                          sesAuthMode === "smtp"
                            ? "bg-white/15 text-white"
                            : "text-neutral-400 hover:text-white"
                        }`}
                      >
                        SES SMTP
                      </button>
                    </div>
                  </div>
                </div>

                {sesAuthMode === "iam" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                        AWS Access Key ID
                      </label>
                      <input
                        type="text"
                        value={sesAccessKeyId}
                        onChange={(e) => setSesAccessKeyId(e.target.value)}
                        placeholder="AKIAIOSFODNN7EXAMPLE"
                        className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                        AWS Secret Access Key{" "}
                        {config.ses.hasSecretAccessKey && (
                          <span className="font-mono text-emerald-400">
                            ({config.ses.secretAccessKeyHint})
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <input
                          type={showSesSecret ? "text" : "password"}
                          value={sesSecretKey}
                          onChange={(e) => setSesSecretKey(e.target.value)}
                          placeholder={
                            config.ses.hasSecretAccessKey ? "Leave blank to keep…" : "Secret key"
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 pr-10 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSesSecret((v) => !v)}
                          aria-label="Toggle secret visibility"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                        >
                          {showSesSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                        SES SMTP Username
                      </label>
                      <input
                        type="text"
                        value={sesSmtpUser}
                        onChange={(e) => setSesSmtpUser(e.target.value)}
                        placeholder="AKIA..."
                        className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                        SES SMTP Password{" "}
                        {config.ses.hasSmtpPass && (
                          <span className="font-mono text-emerald-400">
                            ({config.ses.smtpPassHint})
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <input
                          type={showSesSecret ? "text" : "password"}
                          value={sesSmtpPass}
                          onChange={(e) => setSesSmtpPass(e.target.value)}
                          placeholder={
                            config.ses.hasSmtpPass ? "Leave blank to keep…" : "SMTP password"
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 pr-10 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSesSecret((v) => !v)}
                          aria-label="Toggle password visibility"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                        >
                          {showSesSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                    SES From Email Override (optional)
                  </label>
                  <input
                    type="email"
                    value={sesFrom}
                    onChange={(e) => setSesFrom(e.target.value)}
                    placeholder={fromEmail || "verified@yourdomain.com"}
                    className="w-full rounded-xl border border-white/10 bg-[#18181b] px-3.5 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Save & Test Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
            <div className="flex flex-1 items-center gap-2">
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="test@example.com"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#18181b] px-3 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || saving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Test {MAIL_PROVIDER_LABELS[editingProvider]}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSave()}
              disabled={saving || testing}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-neutral-200 cursor-pointer disabled:opacity-50 shrink-0"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save Configuration</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
