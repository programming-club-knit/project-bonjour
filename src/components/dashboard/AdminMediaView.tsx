"use client";

import { useState } from "react";
import Image from "@/components/ui/cloud-image";
import { ImageIcon, Loader2, Trash2, Upload, X } from "lucide-react";
import Pagination from "@/components/dashboard/Pagination";
import { FieldError } from "@/components/dashboard/event-form/FormParts";
import { MAX_IMAGE_MB } from "@/lib/upload-client";
import type { MediaItem, PageInfo } from "@/lib/types/admin";
import StaggerList from "@/components/motion/StaggerList";

interface AdminMediaViewProps {
  media: MediaItem[];
  pageInfo: PageInfo;
  loading: boolean;
  canManage: boolean;
  /** Uploads and saves; resolves to an error message, or null when it worked. */
  onAdd: (file: File, title: string, description: string) => Promise<string | null>;
  onDelete: (item: MediaItem) => void;
  onPageChange: (page: number) => void;
}

const uploadedOn = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

const inputClass =
  "w-full px-3.5 py-2.5 bg-[#18181b] border border-white/10 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white/30";

export default function AdminMediaView({
  media,
  pageInfo,
  loading,
  canManage,
  onAdd,
  onDelete,
  onPageChange,
}: AdminMediaViewProps) {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [lightbox, setLightbox] = useState<MediaItem | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const resetUpload = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setUploadError(null);
    setUploadOpen(false);
    setFile(null);
    setPreviewUrl(null);
    setTitle("");
    setDescription("");
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = ""; // lets the same file be chosen again
    if (!picked) return;
    setUploadError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    if (!title) setTitle(picked.name.replace(/\.[^.]+$/, ""));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim() || uploading) return;
    setUploading(true);
    setUploadError(null);
    const failure = await onAdd(file, title.trim(), description.trim());
    setUploading(false);
    if (failure) setUploadError(failure); // the form stays open with everything typed
    else resetUpload();
  };

  return (
    <>
    <StaggerList className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-neutral-400">
          {pageInfo.total} {pageInfo.total === 1 ? "item" : "items"} in the library
        </p>
        {canManage && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-md transition-all cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Upload Media</span>
          </button>
        )}
      </div>

      {media.length > 0 ? (
        <div
          aria-busy={loading}
          className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 transition-opacity ${
            loading ? "opacity-60" : ""
          }`}
        >
          {media.map((item) => (
            <div
              key={item.id}
              className="group rounded-2xl bg-[#111113] border border-white/10 hover:border-white/20 transition-all overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setLightbox(item)}
                className="relative block w-full aspect-video bg-neutral-900 cursor-pointer"
                aria-label={`Preview ${item.title}`}
              >
                <Image
                  src={item.imageUrl}
                  alt={item.title}
                  fill
                  sizes="(min-width: 1280px) 25vw, (min-width: 640px) 40vw, 100vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </button>

              <div className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    {item.title}
                  </h3>
                  {item.description && (
                    <p className="text-xs text-neutral-400 mt-1 line-clamp-2">
                      {item.description}
                    </p>
                  )}
                  <p className="text-[11px] text-neutral-500 font-mono mt-2">
                    {uploadedOn(item.createdAt)}
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    aria-label={`Delete ${item.title}`}
                    title="Delete media"
                    className="p-1.5 text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 bg-[#111113] rounded-2xl border border-white/10">
          <ImageIcon className="w-8 h-8 text-neutral-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-white">No media yet</p>
          <p className="text-xs text-neutral-400 mt-1">
            {canManage ? "Upload photos from your events to start the library." : "Photos from events will show here."}
          </p>
        </div>
      )}

      <Pagination info={pageInfo} onPageChange={onPageChange} loading={loading} noun={["item", "items"]} />
    </StaggerList>

      {/* Upload modal */}
      {uploadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Upload media"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
        >
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-md bg-[#111113] border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200"
          >
            <button
              type="button"
              onClick={resetUpload}
              disabled={uploading}
              className="absolute top-5 right-5 text-neutral-400 hover:text-white cursor-pointer"
              aria-label="Close upload dialog"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-white tracking-tight">
              Upload Media
            </h3>

            <label className="relative flex flex-col items-center justify-center aspect-video rounded-xl border border-dashed border-white/20 bg-[#18181b] hover:border-white/40 text-xs text-neutral-400 cursor-pointer overflow-hidden transition-colors">
              {previewUrl ? (
                <Image
                  src={previewUrl}
                  alt="Selected file preview"
                  fill
                  unoptimized
                  className="object-cover"
                />
              ) : (
                <>
                  <Upload className="w-5 h-5 mb-2" />
                  <span>Click to choose an image</span>
                  <span className="mt-1 text-[11px] text-neutral-500">
                    JPG, PNG, WebP or GIF, up to {MAX_IMAGE_MB} MB
                  </span>
                </>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFile}
                disabled={uploading}
                className="sr-only"
              />
            </label>

            <input
              type="text"
              required
              placeholder="Title"
              aria-label="Title"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
            <textarea
              rows={3}
              placeholder="Description (optional)"
              aria-label="Description"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`${inputClass} resize-none`}
            />

            {uploadError && <FieldError message={uploadError} />}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={resetUpload}
                disabled={uploading}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!file || !title.trim() || uploading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {uploading ? "Uploading…" : "Upload"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200"
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute top-5 right-5 text-neutral-300 hover:text-white cursor-pointer"
            aria-label="Close preview"
          >
            <X className="w-6 h-6" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl"
          >
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-neutral-900">
              <Image
                src={lightbox.imageUrl}
                alt={lightbox.title}
                fill
                sizes="768px"
                className="object-contain"
              />
            </div>
            <p className="mt-3 text-sm font-bold text-white">{lightbox.title}</p>
            {lightbox.description && (
              <p className="text-xs text-neutral-400 mt-1">{lightbox.description}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
