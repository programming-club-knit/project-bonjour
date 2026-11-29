"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import {
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { api, detailedErrorMessage, errorMessage } from "@/lib/api-client";
import {
  MAX_IMAGE_MB,
  uploadImage,
  validateImageFile,
} from "@/lib/upload-client";
import { useApi } from "@/lib/use-api";
import { ErrorBlock, LoadingBlock } from "@/components/dashboard/ListStates";
import StaggerList from "@/components/motion/StaggerList";
import { useAdminDashboard } from "@/context/AdminDashboardContext";
import type {
  AdminTestimonial,
  TestimonialImageStorage,
  TestimonialInput,
} from "@/lib/types/admin";

interface TestimonialsResponse {
  testimonials: AdminTestimonial[];
}

function TestimonialForm({
  testimonial,
  onSave,
  onClose,
}: {
  testimonial: AdminTestimonial | null;
  onSave: (
    input: TestimonialInput,
    id?: string,
    mongoImage?: File | null
  ) => Promise<string | null>;
  onClose: () => void;
}) {
  const [name, setName] = useState(testimonial?.name ?? "");
  const [designation, setDesignation] = useState(testimonial?.designation ?? "");
  const [companyName, setCompanyName] = useState(testimonial?.companyName ?? "");
  const [quote, setQuote] = useState(testimonial?.quote ?? "");
  const [imageStorage, setImageStorage] = useState<TestimonialImageStorage>(
    testimonial?.imageStorage ?? "url"
  );
  const [imageUrl, setImageUrl] = useState(
    testimonial?.imageStorage === "mongodb" ? "" : testimonial?.imageUrl ?? ""
  );
  const [mongoImageFile, setMongoImageFile] = useState<File | null>(null);
  const [published, setPublished] = useState(testimonial?.published ?? false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mongoFileInput = useRef<HTMLInputElement>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || uploading) return;
    setSaving(true);
    setFormError(null);
    const failure = await onSave(
      { name, designation, companyName, quote, imageUrl, imageStorage, published },
      testimonial?.id,
      mongoImageFile
    );
    if (failure) {
      setFormError(failure);
      setSaving(false);
      return;
    }
    onClose();
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadError(null);
    setUploading(true);
    try {
      setImageUrl(await uploadImage(file));
      setImageStorage("url");
      setMongoImageFile(null);
    } catch (error) {
      setUploadError(errorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  const handleMongoFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadError(null);
    try {
      validateImageFile(file);
      setMongoImageFile(file);
      setImageStorage("mongodb");
      setImageUrl("");
    } catch (error) {
      setUploadError(errorMessage(error));
    }
  };

  const fieldClass =
    "mt-1 w-full rounded-xl border border-white/10 bg-[#18181b] px-3 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-white/30 focus:outline-none";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={testimonial ? "Edit testimonial" : "Add testimonial"}
      onClick={() => !saving && !uploading && onClose()}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="relative w-full max-w-xl space-y-5 rounded-3xl border border-white/15 bg-[#111113] p-6 shadow-2xl sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={saving || uploading}
          aria-label="Close form"
          className="absolute right-5 top-5 rounded-lg p-1.5 text-neutral-400 hover:bg-white/5 hover:text-white disabled:opacity-50"
        >
          <X className="h-5 w-5" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-white">
            {testimonial ? "Edit testimonial" : "Add a testimonial"}
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            Published testimonials appear in the homepage carousel.
          </p>
        </div>

        <label className="block text-xs font-medium text-neutral-300">
          Person&apos;s name
          <input
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={fieldClass}
            placeholder="e.g. Alex Kumar"
          />
        </label>

        <label className="block text-xs font-medium text-neutral-300">
          Role or designation
          <input
            maxLength={150}
            value={designation}
            onChange={(event) => setDesignation(event.target.value)}
            className={fieldClass}
            placeholder="e.g. Club member, Batch 2027"
          />
        </label>

        <label className="block text-xs font-medium text-neutral-300">
          Company where they work
          <input
            maxLength={150}
            value={companyName}
            onChange={(event) => setCompanyName(event.target.value)}
            className={fieldClass}
            placeholder="e.g. Acme Inc."
          />
        </label>

        <label className="block text-xs font-medium text-neutral-300">
          Quote
          <textarea
            required
            maxLength={3500}
            rows={5}
            value={quote}
            onChange={(event) => setQuote(event.target.value)}
            className={`${fieldClass} resize-y`}
            placeholder="What did they say about their experience?"
          />
          <span className="mt-1 block text-right text-[11px] text-neutral-500">
            {quote.length} / 3500
          </span>
        </label>

        <div>
          <label htmlFor="testimonial-image" className="block text-xs font-medium text-neutral-300">
            Image
          </label>
          <div className="mt-1 flex flex-col gap-2 sm:flex-row">
            <input
              id="testimonial-image"
              type="url"
              maxLength={2000}
              value={imageUrl}
              onChange={(event) => {
                setImageUrl(event.target.value);
                setImageStorage("url");
                setMongoImageFile(null);
              }}
              className={`${fieldClass} mt-0 sm:flex-1`}
              placeholder="Paste an image URL or upload a file"
            />
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFile}
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose a testimonial image to upload"
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={uploading || saving}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading ? "Uploading…" : "Upload"}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-neutral-500">
            JPG, PNG, WebP or GIF, up to {MAX_IMAGE_MB} MB.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              ref={mongoFileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleMongoFile}
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose a testimonial image to store in MongoDB"
            />
            <button
              type="button"
              onClick={() => mongoFileInput.current?.click()}
              disabled={uploading || saving}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              Store photo in MongoDB
            </button>
            <span className="text-[11px] text-neutral-500">
              {mongoImageFile
                ? `${mongoImageFile.name} will be saved with this testimonial.`
                : imageStorage === "mongodb"
                  ? "The current MongoDB photo will be kept."
                  : "This option stores the image in MongoDB instead of Cloudinary."}
            </span>
          </div>
          {uploadError && (
            <p role="alert" className="mt-2 text-xs text-red-400">
              {uploadError}
            </p>
          )}
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <input
            type="checkbox"
            checked={published}
            onChange={(event) => setPublished(event.target.checked)}
            className="mt-0.5 accent-white"
          />
          <span>
            <span className="block text-sm font-medium text-white">Publish on homepage</span>
            <span className="mt-0.5 block text-xs text-neutral-400">
              Leave unchecked to save it as a draft.
            </span>
          </span>
        </label>

        {formError && (
          <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-400">
            {formError}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || uploading}
            className="rounded-xl px-4 py-2.5 text-sm text-neutral-300 hover:bg-white/5 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-neutral-200 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Saving…" : testimonial ? "Save changes" : "Add testimonial"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function TestimonialsPage() {
  const { role } = useAdminDashboard();
  const canManage = role === "admin";
  const { data, error, loading, reload } = useApi<TestimonialsResponse>(
    "/api/admin/testimonials"
  );
  const [editing, setEditing] = useState<AdminTestimonial | "new" | null>(null);
  const [selected, setSelected] = useState<AdminTestimonial | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleSave = async (
    input: TestimonialInput,
    id?: string,
    mongoImage?: File | null
  ) => {
    try {
      const body = new FormData();
      body.set("name", input.name);
      body.set("designation", input.designation);
      body.set("companyName", input.companyName);
      body.set("quote", input.quote);
      body.set("imageUrl", input.imageUrl);
      body.set("imageStorage", input.imageStorage);
      body.set("published", String(input.published));
      if (mongoImage) body.set("mongoImage", mongoImage);

      await api(id ? `/api/admin/testimonials/${id}` : "/api/admin/testimonials", {
        method: id ? "PATCH" : "POST",
        body,
      });
      await reload();
      return null;
    } catch (error) {
      return detailedErrorMessage(error);
    }
  };

  const handleDelete = async (testimonial: AdminTestimonial) => {
    if (!window.confirm(`Delete the testimonial from "${testimonial.name}"? This can't be undone.`)) {
      return;
    }
    setActionError(null);
    try {
      await api(`/api/admin/testimonials/${testimonial.id}`, { method: "DELETE" });
      await reload();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  if (error && !data) {
    return <ErrorBlock title="Couldn't load testimonials" message={error} onRetry={reload} />;
  }
  if (loading || !data) return <LoadingBlock label="Loading testimonials…" />;

  return (
    <StaggerList className="space-y-6">
      {actionError && (
        <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {actionError}
        </p>
      )}

      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-400">
            {data.testimonials.length}{" "}
            {data.testimonials.length === 1 ? "testimonial" : "testimonials"}
          </p>
          {data.testimonials.length > 0 && (
            <p className="mt-1 text-[11px] text-neutral-500">
              Select a card to read the full testimonial.
            </p>
          )}
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-neutral-200"
          >
            <Plus className="h-4 w-4" />
            Add testimonial
          </button>
        )}
      </div>

      {data.testimonials.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#111113] p-10 text-center">
          <h2 className="text-lg font-semibold text-white">
            {canManage ? "No testimonials yet" : "No published testimonials yet"}
          </h2>
          <p className="mt-2 text-sm text-neutral-400">
            {canManage
              ? "Add a testimonial and publish it to show it on the homepage."
              : "Published testimonials will appear here."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {data.testimonials.map((testimonial) => (
            <article
              key={testimonial.id}
              className="group flex h-[360px] flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111113] transition-colors hover:border-white/20"
            >
              <button
                type="button"
                onClick={() => setSelected(testimonial)}
                aria-label={`Read full testimonial from ${testimonial.name}`}
                className="flex min-h-0 w-full flex-1 text-left"
              >
                <div className="flex min-h-0 flex-1 flex-col p-5 sm:p-6">
                  <div className="flex shrink-0 items-start gap-3.5">
                    {testimonial.imageUrl ? (
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-neutral-900 sm:h-16 sm:w-16">
                        <Image
                          src={testimonial.imageUrl}
                          alt={testimonial.name}
                          fill
                          unoptimized
                          sizes="64px"
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-neutral-500 sm:h-16 sm:w-16">
                        <UserRound className="h-7 w-7" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-bold leading-tight text-white sm:text-lg">
                            {testimonial.name}
                          </h2>
                          {testimonial.designation && (
                            <p className="mt-1 truncate text-sm text-neutral-500">
                              {testimonial.designation}
                            </p>
                          )}
                        </div>
                        {testimonial.companyName && (
                          <span className="max-w-[40%] shrink-0 truncate text-right text-sm text-neutral-400">
                            {testimonial.companyName}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <p className="mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain whitespace-pre-wrap pr-2 text-[15px] leading-relaxed text-neutral-200 sm:text-base">
                    {testimonial.quote}
                  </p>
                </div>
              </button>
              {canManage && (
                <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${
                      testimonial.published
                        ? "bg-emerald-400/10 text-emerald-300"
                        : "bg-neutral-400/10 text-neutral-400"
                    }`}
                  >
                    {testimonial.published ? "Published" : "Draft"}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(testimonial)}
                      aria-label={`Edit testimonial from ${testimonial.name}`}
                      className="rounded-lg p-2 text-neutral-400 hover:bg-white/10 hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(testimonial)}
                      aria-label={`Delete testimonial from ${testimonial.name}`}
                      className="rounded-lg p-2 text-neutral-400 hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Testimonial from ${selected.name}`}
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label="Close testimonial"
            className="absolute right-5 top-5 text-neutral-300 transition-colors hover:text-white"
          >
            <X className="h-6 w-6" />
          </button>
          <article
            onClick={(event) => event.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#111113]"
          >
            <div className="relative aspect-video bg-neutral-900">
              {selected.imageUrl ? (
                <Image
                  src={selected.imageUrl}
                  alt={selected.name}
                  fill
                  unoptimized
                  sizes="768px"
                  className="object-contain"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-neutral-600">
                  <UserRound className="h-14 w-14" />
                </div>
              )}
            </div>
            <div className="p-5 sm:p-7">
              <h2 className="text-xl font-bold text-white">{selected.name}</h2>
              {selected.designation && (
                <p className="mt-1 text-sm text-neutral-400">
                  {selected.designation}
                </p>
              )}
              <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-neutral-300">
                {selected.quote}
              </p>
            </div>
          </article>
        </div>
      )}

      {canManage && editing !== null && (
        <TestimonialForm
          key={editing === "new" ? "new" : editing.id}
          testimonial={editing === "new" ? null : editing}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}
    </StaggerList>
  );
}
