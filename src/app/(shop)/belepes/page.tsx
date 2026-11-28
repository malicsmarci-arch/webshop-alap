import type { Metadata } from "next";
import { LoginForm } from "@/components/forms/auth-forms";
import { Notice } from "@/components/ui/notice";
import { IS_DEMO_ENV } from "@/config/brand";

export const metadata: Metadata = { title: "Belépés", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="container-page grid max-w-5xl gap-10 py-14 md:grid-cols-2">
      <div className="space-y-3">
        <p className="eyebrow">Fiók</p>
        <h1 className="text-4xl">Belépés</h1>
        <p className="text-muted">Rendelések, mentett tervek, kivitelezési projektek és partneri árak egy helyen.</p>
        {IS_DEMO_ENV && (
          <Notice kind="demo" title="Demó fiókok (csak fejlesztői környezet)">
            Jelszó mindegyikhez: <code>Demo-jelszo-2026</code>
            <ul className="mt-1 list-disc pl-4">
              <li>tulajdonos@demo.webshop.test – admin (OWNER)</li>
              <li>ertekesites@ / muhely@ / szerelo@ / tartalom@demo.webshop.test</li>
              <li>vasarlo@demo.webshop.test – lakossági vásárló</li>
              <li>partner@demo.webshop.test – jóváhagyott B2B partner (admin)</li>
              <li>fuggo@demo.webshop.test – jóváhagyásra váró partner</li>
            </ul>
          </Notice>
        )}
      </div>
      <div className="rounded-[var(--radius-xl)] border border-line bg-white/80 p-6 md:p-8"><LoginForm next={next} /></div>
    </div>
  );
}
