"use client";
import { storageKey } from "@/config/brand";
/**
 * Kliensoldali eseménymérés. Mindig a saját, első feles naplóba ír (anonim
 * munkamenet-azonosítóval). GA4 felé (window.dataLayer) csak kifejezett
 * analitikai hozzájárulás ÉS beállított Measurement ID esetén továbbít.
 */
export type ClientEvent =
  | "product_view" | "add_to_cart" | "begin_checkout" | "b2b_registration";

declare global {
  interface Window { dataLayer?: unknown[] }
}

function sid(): string {
  try {
    let s = sessionStorage.getItem(storageKey("sid"));
    if (!s) {
      s = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem(storageKey("sid"), s);
    }
    return s;
  } catch {
    return "nosession";
  }
}

export function consentGiven(): boolean {
  try {
    return localStorage.getItem(storageKey("consent")) === "analytics";
  } catch {
    return false;
  }
}

export function track(name: ClientEvent, params: Record<string, unknown> = {}) {
  try {
    const body = JSON.stringify({ name, params, sessionId: sid(), path: location.pathname });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/analytics", new Blob([body], { type: "application/json" }));
    else void fetch("/api/analytics", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
    if (consentGiven() && process.env.NEXT_PUBLIC_GA4_ID) {
      window.dataLayer = window.dataLayer ?? [];
      window.dataLayer.push({ event: name, ...params, debug_mode: true });
    }
  } catch {
    /* a mérés soha nem törheti el a felületet */
  }
}
