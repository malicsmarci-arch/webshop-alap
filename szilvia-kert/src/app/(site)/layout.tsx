import { Analytics } from "@/components/analytics";
import { JsonLd } from "@/components/json-ld";
import { MobileCallBar } from "@/components/mobile-call-bar";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { hasGallery } from "@/content/gallery";
import { localBusinessSchema, websiteSchema } from "@/lib/seo";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#tartalom" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-primrose focus:px-5 focus:py-3 focus:font-semibold focus:text-ink">
        Ugrás a tartalomra
      </a>
      <SiteHeader showGallery={hasGallery()} />
      <main id="tartalom">{children}</main>
      <SiteFooter />
      <MobileCallBar />
      <Analytics />
      <JsonLd data={localBusinessSchema()} />
      <JsonLd data={websiteSchema()} />
    </>
  );
}
