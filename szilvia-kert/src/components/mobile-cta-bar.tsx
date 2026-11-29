"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Phone } from "lucide-react";
import { SITE } from "@/config/site";
import { cn } from "@/lib/cn";

/**
 * Mobil alsó sáv: az ajánlatkérés és a hívás mindig egy hüvelykujjnyira van.
 * Nem tolakodó: csak akkor jelenik meg, amikor a látogató már legörgetett az első képernyőről,
 * és az ajánlatkérő oldalon (ahol már a cél előtt áll) egyáltalán nem.
 */
export function MobileCtaBar() {
  const pathname = usePathname();
  const hidden = pathname.startsWith("/ajanlatkeres") || pathname.startsWith("/admin");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (hidden) return;
    const onScroll = () => setVisible(window.scrollY > 480);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [hidden, pathname]);

  useEffect(() => {
    document.body.classList.toggle("has-cta-bar", !hidden);
    return () => document.body.classList.remove("has-cta-bar");
  }, [hidden]);

  if (hidden) return null;
  return (
    <div
      data-track-place="mobil-sav"
      aria-hidden={!visible}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-3 pt-2.5 backdrop-blur transition-transform duration-200 lg:hidden",
        "pb-[max(0.625rem,env(safe-area-inset-bottom))]",
        visible ? "translate-y-0" : "translate-y-full",
      )}
    >
      <div className="flex gap-2.5">
        <Link href="/ajanlatkeres" data-quote-cta tabIndex={visible ? 0 : -1} className="btn btn-primary !min-h-[3.25rem] flex-1">
          Ajánlatot kérek
        </Link>
        {SITE.phone && (
          <a href={`tel:${SITE.phone}`} tabIndex={visible ? 0 : -1} className="btn btn-dark !min-h-[3.25rem] !px-5">
            <Phone aria-hidden size={19} />
            Hívás
          </a>
        )}
      </div>
    </div>
  );
}
