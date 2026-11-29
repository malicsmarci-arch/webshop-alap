"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CONSENT_KEY, track } from "@/lib/track";

const GA_ID = process.env.NEXT_PUBLIC_GA4_ID;

/** Eseménynév, amellyel bárhonnan újra megnyitható a hozzájárulás-kérő (pl. az adatkezelési oldalról). */
export const CONSENT_REOPEN_EVENT = "kert:meres-beallitas";

function gtag(...args: unknown[]) {
  window.dataLayer = window.dataLayer ?? [];
  // a gtag.js az `arguments` objektumot várja a dataLayerben, nem tömböt
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments.length ? arguments : args);
}

/**
 * A GA4 betöltése – KIZÁRÓLAG elfogadott hozzájárulás után hívjuk. Consent Mode v2: a hirdetési célú
 * tárolás és jelek mindig tiltva maradnak, csak a látogatottságmérés (analytics_storage) engedélyezett.
 */
function loadGa(id: string) {
  if (document.getElementById("ga4")) return;
  window.gtag = gtag;
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
  gtag("js", new Date());
  gtag("config", id);
  const s = document.createElement("script");
  s.id = "ga4";
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

/** Visszavonás: jelezzük a GA-nak, töröljük a GA-sütiket, és újratöltéssel a szkript is eltűnik. */
function revokeGa() {
  if (typeof window.gtag === "function") window.gtag("consent", "update", { analytics_storage: "denied" });
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0].trim();
    if (!name.startsWith("_ga")) continue;
    for (const domain of ["", `; domain=${location.hostname}`, `; domain=.${location.hostname.split(".").slice(-2).join(".")}`]) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
  }
}

/**
 * Kattintásmérés egyetlen, delegált eseménykezelővel (telefon, e-mail, ajánlatkérő gombok),
 * valamint a GA4 betöltése – kizárólag beállított azonosító és hozzájárulás esetén.
 * Azonosító nélkül nincs külső szkript, nincs süti, ezért hozzájárulás-kérő sáv sem jelenik meg.
 */
export function Analytics() {
  const [ask, setAsk] = useState(false);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a, button");
      if (!a) return;
      const place = a.closest("[data-track-place]")?.getAttribute("data-track-place") ?? undefined;
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("tel:")) track("phone_click", place);
      else if (href.startsWith("mailto:")) track("email_click", place);
      else if (a.hasAttribute("data-quote-cta")) track("quote_cta_click", place);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    if (!GA_ID) return;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(CONSENT_KEY);
    } catch {
      /* privát mód */
    }
    if (stored === "igen") loadGa(GA_ID);
    else if (stored !== "nem") setAsk(true);
    // a döntés bármikor megváltoztatható: az adatkezelési oldal gombja újra megnyitja a kérdést
    const reopen = () => setAsk(true);
    window.addEventListener(CONSENT_REOPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_REOPEN_EVENT, reopen);
  }, []);

  if (!GA_ID || !ask) return null;
  const answer = (yes: boolean) => {
    try {
      localStorage.setItem(CONSENT_KEY, yes ? "igen" : "nem");
    } catch {
      /* privát mód */
    }
    if (yes) loadGa(GA_ID);
    else if (document.getElementById("ga4")) {
      // korábban elfogadta, most visszavonja
      revokeGa();
      location.reload();
      return;
    }
    setAsk(false);
  };
  return (
    <div role="region" aria-label="Hozzájárulás a látogatottság méréséhez" className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-xl rounded-2xl bg-white p-5 shadow-[0_12px_40px_rgba(21,35,26,0.25)] lg:bottom-6">
      <p className="text-[0.9375rem]">
        A látogatottság méréséhez Google Analytics sütit használnék – csak ha beleegyezik. Részletek az{" "}
        <Link href="/adatkezeles" className="link">adatkezelési tájékoztatóban</Link>.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn btn-dark !min-h-12 flex-1" onClick={() => answer(true)}>Rendben</button>
        <button type="button" className="btn btn-outline !min-h-12 flex-1" onClick={() => answer(false)}>Nem kérem</button>
      </div>
    </div>
  );
}
