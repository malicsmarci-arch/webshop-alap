import type { Metadata } from "next";

export const metadata: Metadata = { title: { absolute: "Ajánlatkérések – admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-mist">{children}</div>;
}
