import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "neutral" | "oak" | "success" | "warning" | "danger" | "info" | "dark" | "demo";
const tones: Record<Tone, string> = {
  neutral: "bg-sand text-graphite",
  oak: "bg-oak-light text-oak-dark",
  success: "bg-moss-light text-moss",
  warning: "bg-amber-light text-amber",
  danger: "bg-rust-light text-rust",
  info: "bg-slate-light text-slate",
  dark: "bg-ink text-paper",
  demo: "bg-amber-light text-amber border border-amber/30 border-dashed",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium leading-5", tones[tone], className)}>{children}</span>;
}

export function DemoBadge({ label = "DEMÓ adat" }: { label?: string }) {
  return <Badge tone="demo" className="uppercase tracking-wider text-[0.65rem]">{label}</Badge>;
}
