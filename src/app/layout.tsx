import type { Metadata, Viewport } from "next";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/manrope";
import "./globals.css";
import { APP_URL, BRAND, PUBLIC_INDEXING } from "@/config/brand";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: `${BRAND.name} – ${BRAND.taglineShort}`, template: `%s | ${BRAND.name}` },
  description: BRAND.shortDescription,
  applicationName: BRAND.name,
  robots: PUBLIC_INDEXING ? { index: true, follow: true } : { index: false, follow: false },
  openGraph: { type: "website", locale: "hu_HU", siteName: BRAND.name },
  manifest: "/manifest.webmanifest",
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: BRAND.theme.paper, width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hu">
      <body className="min-h-dvh">
        <a href="#tartalom" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">Ugrás a tartalomra</a>
        {children}
      </body>
    </html>
  );
}
