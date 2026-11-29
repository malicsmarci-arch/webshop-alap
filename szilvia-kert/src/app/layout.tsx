import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE } from "@/config/site";
import { isIndexable, siteUrl } from "@/server/env";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `Kertgondozás Keszthely és környéke – ${SITE.name}`, template: `%s | ${SITE.name}` },
  description: "Kertgondozás, fűnyírás, sövényvágás és rendszeres kertfenntartás Keszthelyen, Hévízen, Gyenesdiáson és a Balaton nyugati partján. Kérjen ajánlatot fotóval.",
  applicationName: SITE.name,
  robots: isIndexable() ? { index: true, follow: true } : { index: false, follow: false },
  openGraph: { type: "website", locale: "hu_HU", siteName: SITE.name, images: [{ url: "/og.png", width: 1200, height: 630, alt: `${SITE.name} – ${SITE.tagline}` }] },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#1e3b2c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hu">
      <body>{children}</body>
    </html>
  );
}
