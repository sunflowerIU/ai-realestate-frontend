"use client";
/* eslint-disable @next/next/no-img-element -- ImageKit CDN URLs and local blob previews use native lazy loading. */

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { toast } from "@/components/ui/toast";
import type { PropertyImage } from "@/lib/api/client";
import type { PropertyImageDraft } from "./property-images";

const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxSourceBytes = 20 * 1024 * 1024;

function editPreviewUrl(source: string) {
  const url = new URL(source);
  url.searchParams.set("tr", "w-240,q-10,f-webp");
  return url.toString();
}

function validPhoto(file: File) {
  if (!acceptedTypes.has(file.type)) {
    toast.error("Choose a JPEG, PNG, or WebP image.");
    return false;
  }
  if (file.size > maxSourceBytes) {
    toast.error("Choose an image smaller than 20 MB.");
    return false;
  }
  return true;
}

function LocalPhoto({ file, alt, className }: { file: File; alt: string; className: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} alt={alt} className={className} loading="lazy" decoding="async" />;
}

function SavedPhoto({ image, alt, className }: { image: PropertyImage; alt: string; className: string }) {
  const [useOriginal, setUseOriginal] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (failed) return <p className="rounded-md border border-[var(--app-border)] p-3 text-xs text-[var(--app-muted)]">Photo could not be loaded.</p>;

  return <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-[var(--app-surface)]">
    {!loaded && <div role="status" aria-label={`Loading ${alt}`} className="absolute inset-0 grid place-items-center text-[var(--app-muted)]"><LoaderCircle size={22} className="animate-spin" aria-hidden="true" /></div>}
    <img
      src={useOriginal ? image.url : editPreviewUrl(image.url)}
      alt={alt}
      className={`${className} ${loaded ? "" : "opacity-0"}`}
      loading="eager"
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => useOriginal ? setFailed(true) : setUseOriginal(true)}
    />
  </div>;
}

export function PropertyImagePicker({
  existing,
  loading = false,
  loadError = false,
  draft,
  onChange,
  disabled = false,
  editing = false,
}: {
  existing: PropertyImage[];
  loading?: boolean;
  loadError?: boolean;
  draft: PropertyImageDraft;
  onChange: (next: PropertyImageDraft) => void;
  disabled?: boolean;
  editing?: boolean;
}) {
  const [showImages, setShowImages] = useState(false);
  const previewsVisible = !editing || showImages;
  const cover = existing.find((image) => image.isCover);
  const gallery = existing.filter((image) => !image.isCover);
  const count = existing.length + Number(Boolean(draft.cover)) + draft.gallery.length;
  const remaining = Math.max(0, 5 - count);
  const galleryRemaining = Math.max(0, remaining - Number(!cover && !draft.cover));

  function chooseCover(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !validPhoto(file)) return;
    if (count >= 5 && !draft.cover) {
      toast.error("A property can have at most five images.");
      return;
    }
    onChange({ ...draft, cover: file });
  }

  function chooseGallery(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || !files.every(validPhoto)) return;
    if (files.length > galleryRemaining) {
      toast.error(`Only ${galleryRemaining} more gallery ${galleryRemaining === 1 ? "image" : "images"} can be added.`);
      return;
    }
    onChange({ ...draft, gallery: [...draft.gallery, ...files] });
  }

  return (
    <section className="mx-7 mb-5 rounded-lg border border-[var(--app-border)] bg-[var(--app-soft)] p-5 max-[580px]:mx-5" aria-label="Property photos">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="m-0 text-sm font-bold text-[var(--app-ink)]">Property photos</h3>
          <p className="mt-1 text-xs text-[var(--app-muted)]">One cover and up to four gallery photos. Images are compressed before upload.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {editing && <button type="button" className="rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-bold" onClick={() => setShowImages((visible) => !visible)} aria-expanded={previewsVisible}>{previewsVisible ? "Hide images" : "Show images"}</button>}
          <span className="rounded-full bg-[var(--app-surface)] px-2.5 py-1 text-xs font-bold text-[var(--app-accent)]">{count}/5</span>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="mb-2 block text-xs font-bold">Cover photo</label>
          {!previewsVisible ? <p className="rounded-md border border-dashed border-[var(--app-border)] p-3 text-xs text-[var(--app-muted)]">Cover preview hidden</p> : cover || draft.cover ? (
            <div className="relative overflow-hidden rounded-md border border-[var(--app-border)] bg-[var(--app-surface)]">
              {cover ? <SavedPhoto image={cover} alt="Current property cover" className="aspect-[4/3] w-full object-cover" /> : <LocalPhoto file={draft.cover!} alt="Selected property cover" className="aspect-[4/3] w-full object-cover" />}
              {draft.cover && !cover && !disabled && <button type="button" onClick={() => onChange({ ...draft, cover: null })} className="absolute right-2 top-2 rounded-full bg-white p-1.5 text-slate-900" aria-label="Remove selected cover"><X size={15} /></button>}
            </div>
          ) : <div className="grid aspect-[4/3] place-items-center rounded-md border border-dashed border-[var(--app-border)] text-[var(--app-muted)]"><ImagePlus size={28} /></div>}
          {cover ? <p className="mt-2 text-xs text-[var(--app-muted)]">Current cover is kept until the property is deleted.</p> : (
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs font-bold">
              {draft.cover ? "Change selection" : "Choose cover"}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={chooseCover} disabled={disabled || loading || loadError || (count >= 5 && !draft.cover)} />
            </label>
          )}
        </div>
        <div>
          <label className="mb-2 block text-xs font-bold">Gallery photos</label>
          {previewsVisible ? <div className="grid grid-cols-2 gap-2">
            {gallery.map((image) => <SavedPhoto key={image.id} image={image} alt={image.fileName ?? "Property gallery photo"} className="aspect-[4/3] w-full rounded-md object-cover" />)}
            {draft.gallery.map((file, index) => <div key={`${file.name}-${file.lastModified}-${index}`} className="relative"><LocalPhoto file={file} alt={`Selected gallery photo ${index + 1}`} className="aspect-[4/3] w-full rounded-md object-cover" /><button type="button" onClick={() => onChange({ ...draft, gallery: draft.gallery.filter((_, position) => position !== index) })} className="absolute right-1 top-1 rounded-full bg-white p-1 text-slate-900" aria-label={`Remove selected gallery photo ${index + 1}`} disabled={disabled}><X size={14} /></button></div>)}
          </div> : <p className="rounded-md border border-dashed border-[var(--app-border)] p-3 text-xs text-[var(--app-muted)]">Gallery previews hidden</p>}
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs font-bold">
            Add gallery photos
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={chooseGallery} disabled={disabled || loading || loadError || galleryRemaining === 0} />
          </label>
          <p className="mt-2 text-xs text-[var(--app-muted)]">{loadError ? "Saved photos could not be loaded. Reopen this form to try again." : loading ? "Loading saved photos…" : `${remaining} image slots remaining`}</p>
        </div>
      </div>
    </section>
  );
}
