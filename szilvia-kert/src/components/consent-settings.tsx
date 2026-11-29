"use client";
import { CONSENT_REOPEN_EVENT } from "./analytics";

/** A mérési hozzájárulás módosítása / visszavonása – ugyanolyan könnyen, mint ahogy megadható volt. */
export function ConsentSettings() {
  return (
    <button type="button" className="btn btn-outline !min-h-12" onClick={() => window.dispatchEvent(new Event(CONSENT_REOPEN_EVENT))}>
      Mérési hozzájárulás módosítása
    </button>
  );
}
