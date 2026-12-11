"use client";
/**
 * Eseménymérés a böngészőből.
 *  1. Saját jelzés (/api/esemeny): süti és látogatóazonosító nélkül; a szerver csak naplósort ír belőle.
 *  2. Google Analytics 4: csak ha van beállított mérési azonosító ÉS a látogató hozzájárult.
 * A legfontosabb konverzió a telefonszámra kattintás (az oldalon nincs űrlap). Mérési terv: docs/MERES.md
 */
export type TrackEvent = "phone_click" | "facebook_click" | "service_view";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const CONSENT_KEY = "kert-meres-hozzajarulas";

const GA_NAME: Record<TrackEvent, string> = { phone_click: "phone_click", facebook_click: "facebook_click", service_view: "view_item" };

export function track(name: TrackEvent, detail?: string) {
  try {
    const body = JSON.stringify({ name, path: location.pathname, detail });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/esemeny", new Blob([body], { type: "application/json" }));
    else void fetch("/api/esemeny", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
    if (typeof window.gtag === "function") window.gtag("event", GA_NAME[name], detail ? { detail } : {});
  } catch {
    /* a mérés soha nem törheti el a felületet */
  }
}
