import { IS_DEMO_ENV } from "@/config/brand";

export function DemoBar() {
  if (!IS_DEMO_ENV) return null;
  return (
    <div className="bg-amber-light text-amber">
      <p className="container-page py-1.5 text-center text-xs font-medium">
        Fejlesztői előnézet – minden termékadat, ár és készlet DEMÓ. Fizetés, számlázás és e-mail kizárólag szimulált (mock).
      </p>
    </div>
  );
}
