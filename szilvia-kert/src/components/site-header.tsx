"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Phone, X } from "lucide-react";
import { formatPhone, NAV, SITE } from "@/config/site";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";

export function SiteHeader({ showGallery }: { showGallery: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const links = [...NAV, ...(showGallery ? [{ href: "/referenciak", label: "Munkáim" }] : [])];

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <header className="bg-yew text-white lg:sticky lg:top-0 lg:z-40" data-track-place="fejlec">
      <div className="wrap flex h-16 items-center justify-between gap-4 lg:h-[4.5rem]">
        <Link href="/" aria-label={`${SITE.shortName} – főoldal`} className="-ml-1 rounded-lg p-1">
          <Logo />
        </Link>

        <nav aria-label="Fő navigáció" className="hidden lg:block">
          <ul className="flex items-center gap-8">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={isActive(l.href) ? "page" : undefined} className={cn("py-2 font-medium underline-offset-[0.4em] hover:underline", isActive(l.href) && "underline decoration-primrose decoration-2")}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2 lg:gap-4">
          {SITE.phone && (
            <a href={`tel:${SITE.phone}`} className="hidden items-center gap-2 font-semibold lg:flex">
              <Phone aria-hidden size={17} strokeWidth={2.3} className="text-primrose" />
              {formatPhone(SITE.phone)}
            </a>
          )}
          <Link href="/ajanlatkeres" data-quote-cta className="btn btn-primary !hidden !min-h-11 !px-5 !text-base lg:!inline-flex">
            Ajánlatot kérek
          </Link>
          {SITE.phone && (
            <a href={`tel:${SITE.phone}`} aria-label={`Hívás: ${formatPhone(SITE.phone)}`} className="grid size-11 place-items-center rounded-full bg-white/10 lg:hidden">
              <Phone aria-hidden size={20} />
            </a>
          )}
          <button type="button" className="grid size-11 place-items-center rounded-full bg-white/10 lg:hidden" aria-expanded={open} aria-controls="mobil-menu" onClick={() => setOpen((v) => !v)}>
            <span className="sr-only">{open ? "Menü bezárása" : "Menü megnyitása"}</span>
            {open ? <X aria-hidden size={22} /> : <Menu aria-hidden size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobil-menu" className="fixed inset-x-0 bottom-0 top-16 z-50 overflow-y-auto bg-yew lg:hidden" data-track-place="mobil-menu">
          <nav aria-label="Mobil navigáció" className="wrap flex min-h-full flex-col pb-8 pt-4">
            <ul>
              {[{ href: "/", label: "Főoldal" }, ...links].map((l) => (
                <li key={l.href} className="border-b border-white/15">
                  <Link href={l.href} aria-current={pathname === l.href ? "page" : undefined} className="block py-5 font-display text-[1.75rem] leading-none">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-col gap-3">
              <Link href="/ajanlatkeres" data-quote-cta className="btn btn-primary">
                Ajánlatot kérek
              </Link>
              {SITE.phone && (
                <a href={`tel:${SITE.phone}`} className="btn btn-outline">
                  <Phone aria-hidden size={19} />
                  {formatPhone(SITE.phone)}
                </a>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
