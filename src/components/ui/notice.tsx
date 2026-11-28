import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, FlaskConical, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";

type Kind = "info" | "success" | "warning" | "error" | "demo";
const styles: Record<Kind, string> = {
  info: "bg-slate-light/70 text-slate border-slate/20",
  success: "bg-moss-light text-moss border-moss/20",
  warning: "bg-amber-light text-amber border-amber/25",
  error: "bg-rust-light text-rust border-rust/25",
  demo: "bg-amber-light/60 text-amber border-amber/30 border-dashed",
};
const icons = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle, demo: FlaskConical };

export function Notice({ kind = "info", title, children, className }: { kind?: Kind; title?: string; children?: ReactNode; className?: string }) {
  const Icon = icons[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={cn("flex gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-sm", styles[kind], className)}>
      <Icon className="mt-0.5 size-4.5 shrink-0" aria-hidden />
      <div className="space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed [&_a]:underline">{children}</div>}
      </div>
    </div>
  );
}
