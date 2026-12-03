"use client";
/* eslint-disable @next/next/no-img-element -- ImageKit CDN images use native lazy loading. */

import { useState } from "react";
import { ChevronLeft, ChevronRight, Images } from "lucide-react";
import type { PropertyImage } from "@/lib/api/client";

export function PropertyImageCarousel({ images, loading, error, onRetry }: { images: PropertyImage[]; loading: boolean; error: boolean; onRetry: () => void }) {
  const [active, setActive] = useState(0);
  const ordered = [...images].sort((left, right) => left.position - right.position);
  const index = Math.min(active, Math.max(0, ordered.length - 1));
  const selected = ordered[index];

  return (
    <section className="mb-6 overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]" aria-label="Property photo gallery">
      <div className="flex items-center justify-between border-b border-[var(--app-border)] px-6 py-4">
        <h2 className="m-0 text-sm font-bold">Property photos</h2>
        {ordered.length > 0 && <span className="text-xs text-[var(--app-muted)]">{index + 1} of {ordered.length}</span>}
      </div>
      {selected ? (
        <>
          <div className="relative bg-[var(--app-soft)]">
            <img key={selected.id} src={selected.url} alt={`${selected.isCover ? "Cover photo" : `Property photo ${index + 1}`} of the property`} className="aspect-[16/9] max-h-[600px] w-full object-contain" loading="lazy" decoding="async" />
            {ordered.length > 1 && <>
              <button type="button" className="absolute left-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-900 shadow" onClick={() => setActive((index - 1 + ordered.length) % ordered.length)} aria-label="Previous photo"><ChevronLeft size={22} /></button>
              <button type="button" className="absolute right-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-900 shadow" onClick={() => setActive((index + 1) % ordered.length)} aria-label="Next photo"><ChevronRight size={22} /></button>
            </>}
          </div>
          {ordered.length > 1 && <div className="flex gap-2 overflow-x-auto p-3" aria-label="Choose a property photo">
            {ordered.map((image, position) => <button key={image.id} type="button" onClick={() => setActive(position)} aria-label={`${image.isCover ? "Cover photo" : `Photo ${position + 1}`}`} aria-pressed={position === index} className={`w-24 shrink-0 overflow-hidden rounded-md border-2 ${position === index ? "border-[var(--app-accent)]" : "border-transparent"}`}><img src={image.url} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" decoding="async" /></button>)}
          </div>}
        </>
      ) : <div className="grid min-h-44 place-items-center gap-2 p-6 text-center text-[var(--app-muted)]"><Images size={27} /><p className="m-0 text-xs">{error ? "Photos could not be loaded." : loading ? "Loading photos…" : "No photos added yet."}</p>{error && <button type="button" onClick={onRetry} className="text-xs font-bold text-[var(--app-accent)]">Try again</button>}</div>}
    </section>
  );
}
