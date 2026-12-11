"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Phone, X } from "lucide-react";
import { formatPhone, NAV, SITE } from "@/config/site";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";

/**
 * Ragadós fejléc. Asztali nézetben a telefonszám a fejlécben van; mobilon ikonként, a teljes szám pedig az
 * állandó alsó hívósávban (MobileCallBar) – 320 képpont szélesen a logó mellett nem férne el olvashatóan.
 * FIGYELEM: a fejléc nem kaphat `backdrop-filter`-t, mert az a benne lévő `position: fixed` menü
 * viszonyítási kerete lenne, és a menü nulla magasságú maradna.
 */
export function SiteHeader({ showGallery }: { showGallery: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const links = [...NAV.slice(0, 2), ...(showGallery ? [{ href: "/referenciak", label: "Referenciák" }] : []), ...NAV.slice(2)];
  const headerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  // Nyitott menü = párbeszédablak: a háttér nem görgethető és nem fókuszálható (inert);
  // a Tab a fejlécen belül körbejár; Esc bezár, a fókusz visszakerül a menügombra.
  useEffect(() => {
    if (!open) return;
    const header = headerRef.current;
    const toggle = toggleRef.current;
    const outside = Array.from(document.body.children).filter((el) => el !== header && !el.contains(header) && el.tagName !== "SCRIPT") as HTMLElement[];
    outside.forEach((el) => el.setAttribute("inert", ""));
    document.body.style.overflow = "hidden";
    const focusables = () => Array.from(header?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? []).filter((el) => el.offsetParent !== null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(false);
      if (e.key !== "Tab") return;
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      outside.forEach((el) => el.removeAttribute("inert"));
      document.body.style.overflow = "";
      if (header?.contains(document.activeElement)) toggle?.focus();
    };
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-line bg-paper" data-track-place="fejlec">
      <div className="wrap flex h-16 items-center justify-between gap-3 lg:h-[4.5rem]">
        <Link href="/" aria-label={`${SITE.name} – főoldal`} className="-ml-1 flex-none rounded-lg p-1">
          <Logo />
        </Link>

        <nav aria-label="Fő navigáció" className="hidden lg:block">
          <ul className="flex items-center gap-7">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={isActive(l.href) ? "page" : undefined} className={cn("py-2 font-medium text-ink underline-offset-[0.45em] hover:underline", isActive(l.href) && "underline decoration-lawn decoration-2")}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <a href={`tel:${SITE.phone}`} className="sticky-call btn btn-primary !hidden !min-h-11 !gap-2 !px-4 !text-base lg:!inline-flex">
            <Phone aria-hidden size={18} strokeWidth={2.4} />
            <span className="whitespace-nowrap">{formatPhone(SITE.phone)}</span>
          </a>
          <a href={`tel:${SITE.phone}`} aria-label={`Hívás: ${formatPhone(SITE.phone)}`} className="grid size-11 flex-none place-items-center rounded-full bg-primrose text-ink lg:hidden">
            <Phone aria-hidden size={20} strokeWidth={2.4} />
          </a>
          <button ref={toggleRef} type="button" className="grid size-11 flex-none place-items-center rounded-full bg-mist text-yew lg:hidden" aria-expanded={open} aria-controls="mobil-menu" onClick={() => setOpen((v) => !v)}>
            <span className="sr-only">{open ? "Menü bezárása" : "Menü megnyitása"}</span>
            {open ? <X aria-hidden size={22} /> : <Menu aria-hidden size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobil-menu" role="dialog" aria-modal="true" aria-label="Menü" className="fixed inset-x-0 bottom-0 top-16 z-50 overflow-y-auto bg-paper pb-24 lg:hidden" data-track-place="mobil-menu">
          <nav aria-label="Mobil navigáció" className="wrap pb-8 pt-2">
            <ul>
              {[{ href: "/", label: "Kezdőlap" }, ...links].map((l) => (
                <li key={l.href} className="border-b border-line">
                  <Link href={l.href} aria-current={pathname === l.href ? "page" : undefined} className="block py-4 font-display text-2xl font-semibold text-yew">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}
    </header>
  );
}
