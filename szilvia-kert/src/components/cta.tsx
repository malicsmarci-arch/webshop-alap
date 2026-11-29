import Link from "next/link";
import { Phone } from "lucide-react";
import { formatPhone, SITE } from "@/config/site";
import type { QuoteServiceId } from "@/lib/quote";
import { cn } from "@/lib/cn";

export const quoteHref = (service?: QuoteServiceId) => (service ? `/ajanlatkeres?munka=${service}` : "/ajanlatkeres");

/** A fő cselekvés gombja. Az oldalon mindenhol ugyanazt jelenti és ugyanúgy néz ki. */
export function QuoteButton({ service, children = "Ajánlatot kérek", className }: { service?: QuoteServiceId; children?: React.ReactNode; className?: string }) {
  return (
    <Link href={quoteHref(service)} data-quote-cta className={cn("btn btn-primary", className)}>
      {children}
    </Link>
  );
}

/** Telefonos gomb – csak akkor jelenik meg, ha van megadott telefonszám. */
export function PhoneButton({ className, label }: { className?: string; label?: string }) {
  if (!SITE.phone) return null;
  return (
    <a href={`tel:${SITE.phone}`} className={cn("btn btn-outline", className)}>
      <Phone aria-hidden size={19} strokeWidth={2.2} />
      <span>{label ?? formatPhone(SITE.phone)}</span>
    </a>
  );
}

export function CtaPair({ service, place, className }: { service?: QuoteServiceId; place: string; className?: string }) {
  return (
    <div data-track-place={place} className={cn("flex flex-col gap-3 xs:flex-row xs:flex-wrap", className)}>
      <QuoteButton service={service} />
      <PhoneButton />
    </div>
  );
}
