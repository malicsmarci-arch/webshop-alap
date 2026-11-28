"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { storageKey } from "@/config/brand";

/** Süti-hozzájárulás: alapértelmezésben csak a működéshez szükséges sütik. */
export function ConsentBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(!localStorage.getItem(storageKey("consent")));
    } catch {
      setShow(false);
    }
  }, []);
  if (!show) return null;
  const choose = (v: "necessary" | "analytics") => {
    try { localStorage.setItem(storageKey("consent"), v); } catch { /* */ }
    setShow(false);
  };
  return (
    <div role="dialog" aria-live="polite" aria-label="Sütibeállítások" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-[var(--radius-lg)] border border-line bg-white p-4 shadow-[var(--shadow-lift)] md:p-5">
      <p className="text-sm text-graphite">
        A működéshez szükséges sütiket használunk (kosár, belépés). Analitikai mérést csak az Ön hozzájárulásával végzünk. <Link className="link" href="/info/adatkezelesi-tajekoztato">Adatkezelési tájékoztató</Link>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => choose("necessary")}>Csak a szükséges sütik</Button>
        <Button size="sm" variant="outline" onClick={() => choose("analytics")}>Analitika engedélyezése</Button>
      </div>
    </div>
  );
}
