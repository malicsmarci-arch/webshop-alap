"use client";
/**
 * Eseménymérés a böngészőből.
 *  1. Saját számláló (/api/esemeny): süti és látogatóazonosító nélkül, mindig fut.
 *  2. Google Analytics 4: csak ha van beállított mérési azonosító ÉS a látogató hozzájárult.
 * Mérési terv: docs/MERES.md
 */
export type TrackEvent = "quote_cta_click" | "quote_open" | "quote_start" | "quote_step" | "photo_upload" | "phone_click" | "email_click" | "service_view";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const CONSENT_KEY = "kert-meres-hozzajarulas";

/** GA4-eseménynevek: ahol van ajánlott GA4-esemény, azt használjuk. */
const GA_NAME: Record<TrackEvent | "quote_submit", string> = {
  quote_cta_click: "quote_cta_click",
  quote_open: "quote_open",
  quote_start: "form_start",
  quote_step: "quote_step",
  quote_submit: "generate_lead",
  photo_upload: "photo_upload",
  phone_click: "phone_click",
  email_click: "email_click",
  service_view: "view_item",
};

export function gaEvent(name: TrackEvent | "quote_submit", detail?: string) {
  try {
    if (typeof window.gtag === "function") window.gtag("event", GA_NAME[name], detail ? { detail } : {});
  } catch {
    /* a mérés soha nem törheti el a felületet */
  }
}

export function track(name: TrackEvent, detail?: string) {
  try {
    const body = JSON.stringify({ name, path: location.pathname, detail });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/esemeny", new Blob([body], { type: "application/json" }));
    else void fetch("/api/esemeny", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch {
    /* szándékosan üres */
  }
  gaEvent(name, detail);
}
