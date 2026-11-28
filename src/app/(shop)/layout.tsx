import { ConsentBanner } from "@/components/consent";
import { DemoBar } from "@/components/shop/demo-bar";
import { Footer } from "@/components/shop/footer";
import { Header } from "@/components/shop/header";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <DemoBar />
      <Header />
      <main id="tartalom">{children}</main>
      <Footer />
      <ConsentBanner />
    </>
  );
}
