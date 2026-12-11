import { SITE } from "@/config/site";

/** Három levélből álló jel – a hozott „Silvania kert” arculati kép motívuma alapján. A favicon is ebből készül. */
export function LeafMark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={className} fill="currentColor">
      <path d="M16 3c3.600 4.400 3.600 10.400 0 15.500C12.400 13.400 12.400 7.400 16 3Z" />
      <path d="M3.500 13.500c5.200.300 9.200 3.300 11 9.500-5.400.400-9.800-3-11-9.500Z" />
      <path d="M28.500 13.500c-5.200.300-9.200 3.300-11 9.500 5.400.400 9.800-3 11-9.500Z" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2 text-yew">
      <LeafMark />
      <span className="font-display text-[1.375rem] font-bold leading-none tracking-[-0.02em]">{SITE.name}</span>
    </span>
  );
}
