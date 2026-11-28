"use client";
import { useEffect } from "react";

/** Nyitott menü/fiók: Escape-re zár, a háttér görgetését letiltja. */
export function useDismiss(open: boolean, close: () => void, lockScroll = true) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    if (lockScroll) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close, lockScroll]);
}
