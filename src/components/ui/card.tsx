import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cn("rounded-[var(--radius-lg)] border border-line bg-white/70 backdrop-blur-sm", className)} {...p} />;
}
export function CardHeader({ className, ...p }: ComponentProps<"div">) {
  return <div className={cn("px-5 pt-5 pb-3 md:px-6", className)} {...p} />;
}
export function CardTitle({ className, ...p }: ComponentProps<"h3">) {
  return <h3 className={cn("text-lg font-medium text-ink", className)} {...p} />;
}
export function CardBody({ className, ...p }: ComponentProps<"div">) {
  return <div className={cn("px-5 pb-5 md:px-6", className)} {...p} />;
}
