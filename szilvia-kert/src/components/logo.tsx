import { SITE } from "@/config/site";

/** Tipográfiai szójel egy levélformával. A levél a favicon és a megosztási kép motívuma is. */
export function LeafMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={className}>
      <path d="M16 29C7.5 23.5 5 14.5 16 3c11 11.5 8.500 20.500 0 26Z" fill="currentColor" />
      <path d="M16 27V11" stroke="var(--color-yew)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LeafMark className="text-primrose" />
      <span className="font-display text-[1.375rem] leading-none tracking-[-0.01em]">{SITE.shortName}</span>
    </span>
  );
}
