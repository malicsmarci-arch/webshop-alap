"use client";
import { useId, useState } from "react";
import Image from "next/image";
import type { GalleryImage } from "@/content/gallery";

/** Előtte–utána összehasonlító: a csúszka billentyűzettel és érintéssel is húzható (natív range input). */
export function BeforeAfter({ before, after }: { before: GalleryImage; after: GalleryImage }) {
  const [pos, setPos] = useState(50);
  const id = useId();
  return (
    <div className="relative aspect-[4/3] select-none overflow-hidden rounded-2xl bg-mist">
      <Image src={after.src} width={after.width} height={after.height} alt={after.alt} sizes="(min-width: 1024px) 50vw, 100vw" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <Image src={before.src} width={before.width} height={before.height} alt={before.alt} sizes="(min-width: 1024px) 50vw, 100vw" className="size-full object-cover" />
      </div>
      <span className="absolute left-3 top-3 rounded-full bg-ink/75 px-3 py-1 text-sm font-semibold text-white">Előtte</span>
      <span className="absolute right-3 top-3 rounded-full bg-primrose px-3 py-1 text-sm font-semibold text-ink">Utána</span>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${pos}%` }}>
        <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-lg">↔</span>
      </div>
      <label htmlFor={id} className="sr-only">Előtte–utána csúszka</label>
      <input id={id} type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
    </div>
  );
}
