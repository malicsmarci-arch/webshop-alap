"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CircleCheck } from "lucide-react";
import { formatPhone, SITE } from "@/config/site";
import { AREA_NAMES } from "@/content/areas";
import {
  CONTACT_PREFERENCES, FREQUENCIES, GARDEN_SIZES, QUOTE_SERVICES, fieldErrors, quoteSchema,
  stepContactSchema, stepGardenSchema, stepNeedSchema, type QuoteServiceId,
} from "@/lib/quote";
import { gaEvent, track } from "@/lib/track";
import { PhotoUploader, type PhotoItem } from "./photo-uploader";

/**
 * Háromlépéses ajánlatkérő.
 *
 * Miért több lépés? Mobilon egy hosszú űrlap ijesztő; itt az első képernyő két koppintás
 * (mit kér, milyen gyakran), a személyes adatok a végére kerülnek – addigra a látogató már
 * befektetett a kitöltésbe. A félkész kitöltést a böngészőfül megőrzi (sessionStorage).
 */
interface FormState {
  services: QuoteServiceId[];
  frequency: string;
  settlementChoice: string;
  settlementOther: string;
  gardenSize: string;
  message: string;
  name: string;
  phone: string;
  email: string;
  contactPreference: string;
  consent: boolean;
  hp: string;
}

const EMPTY: FormState = { services: [], frequency: "", settlementChoice: "", settlementOther: "", gardenSize: "", message: "", name: "", phone: "", email: "", contactPreference: "telefon", consent: false, hp: "" };
const STORE_KEY = "kert-ajanlat-piszkozat";
const OTHER = "__mas";
const STEPS = ["Miben segíthetek?", "A kert", "Elérhetőség"] as const;

function newToken(): string {
  return typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Honnan érkezett a látogató az űrlapra – csak a SAJÁT oldalunk útvonalát rögzítjük, külső oldal címét nem. */
function sameOriginReferrerPath(): string | null {
  try {
    const ref = new URL(document.referrer);
    return ref.origin === location.origin ? ref.pathname : null;
  } catch {
    return null;
  }
}

/** Újratöltés után: a kitöltéshez tartozó fotók listája és előnézetei a szerverről. Hiba esetén üres lista – az űrlap enélkül is működik. */
async function restorePhotos(draftToken: string): Promise<PhotoItem[]> {
  try {
    const headers = { "x-draft-token": draftToken };
    const res = await fetch("/api/ajanlat/foto", { headers });
    if (!res.ok) return [];
    const { photos } = (await res.json()) as { photos: { id: string; name: string }[] };
    return await Promise.all(
      photos.map(async (p): Promise<PhotoItem> => {
        const img = await fetch(`/api/ajanlat/foto/${p.id}`, { headers }).catch(() => null);
        return { key: p.id, name: p.name, status: "done", progress: 100, serverId: p.id, previewUrl: img?.ok ? URL.createObjectURL(await img.blob()) : undefined };
      }),
    );
  } catch {
    return [];
  }
}

function Choice({ type, name, value, checked, onChange, children, hint }: { type: "checkbox" | "radio"; name: string; value: string; checked: boolean; onChange: () => void; children: React.ReactNode; hint?: string }) {
  return (
    <label className="choice">
      <input type={type} name={name} value={value} checked={checked} onChange={onChange} />
      <span className="choice-face">
        <span className="choice-mark">
          <Check aria-hidden size={14} strokeWidth={3.2} />
        </span>
        <span>
          {children}
          {hint && <span className="ml-1.5 font-normal opacity-75">{hint}</span>}
        </span>
      </span>
    </label>
  );
}

export function QuoteWizard() {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ reference: string } | null>(null);
  const [draftToken, setDraftToken] = useState("");
  const [ready, setReady] = useState(false);
  const openedAt = useRef(0);
  const started = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // indulás: piszkozat visszatöltése, a hivatkozásból érkező szolgáltatás előre kijelölése
  useEffect(() => {
    openedAt.current = Date.now();
    let restored: Partial<FormState> = {};
    let token = "";
    let savedStep = 0;
    try {
      const raw = sessionStorage.getItem(STORE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { form?: Partial<FormState>; token?: string; step?: number };
        restored = saved.form ?? {};
        token = saved.token ?? "";
        savedStep = saved.step === 1 || saved.step === 2 ? saved.step : 0;
      }
    } catch {
      /* nincs elérhető tároló – az űrlap enélkül is működik */
    }
    const preset = new URLSearchParams(location.search).get("munka");
    const services = [...(restored.services ?? [])];
    if (preset && QUOTE_SERVICES.some((s) => s.id === preset) && !services.includes(preset as QuoteServiceId)) services.push(preset as QuoteServiceId);
    setForm({ ...EMPTY, ...restored, services, consent: false, hp: "" });
    const hadToken = /^[A-Za-z0-9-]{16,64}$/.test(token);
    const activeToken = hadToken ? token : newToken();
    setDraftToken(activeToken);
    // ugyanoda tesszük vissza a látogatót, ahol tartott (csak ha az addigi lépések adatai megvannak)
    if (savedStep > 0 && services.length > 0 && restored.frequency) setStep(savedStep);
    setReady(true);
    // a korábban feltöltött, még el nem küldött fotók visszaállítása a szerverről
    if (hadToken) void restorePhotos(activeToken).then((items) => items.length && setPhotos((current) => (current.length ? current : items)));
    track("quote_open", preset ?? undefined);
  }, []);

  useEffect(() => {
    if (!ready || sent) return;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ form: { ...form, consent: false }, token: draftToken, step }));
    } catch {
      /* szándékosan üres */
    }
  }, [form, draftToken, step, ready, sent]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    if (!started.current) {
      started.current = true;
      track("quote_start");
    }
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (e[key] || (key.startsWith("settlement") && e.settlement) ? { ...e, [key]: "", settlement: key.startsWith("settlement") ? "" : e.settlement } : e));
  };

  const settlement = form.settlementChoice === OTHER ? form.settlementOther.trim() : form.settlementChoice;
  const photoIds = useMemo(() => photos.filter((p) => p.status === "done" && p.serverId).map((p) => p.serverId!), [photos]);
  const uploading = photos.some((p) => p.status === "preparing" || p.status === "uploading");

  const payload = () => ({
    services: form.services,
    frequency: form.frequency,
    settlement,
    gardenSize: form.gardenSize || undefined,
    message: form.message,
    photoIds,
    name: form.name,
    phone: form.phone,
    email: form.email.trim(),
    contactPreference: form.contactPreference,
    consent: form.consent,
  });

  const showErrors = (errs: Record<string, string>) => {
    setErrors(errs);
    requestAnimationFrame(() => {
      const first = document.querySelector<HTMLElement>("[data-field-error]");
      first?.scrollIntoView({ block: "center", behavior: "smooth" });
      errorRef.current?.focus();
    });
  };

  const validateStep = (i: number): boolean => {
    const schema = [stepNeedSchema, stepGardenSchema, stepContactSchema][i];
    const r = schema.safeParse(payload());
    const errs = r.success ? {} : fieldErrors(r.error);
    if (i === 1 && form.services.includes("egyeb") && form.message.trim().length < 5) errs.message = "Írja le pár szóban, miben segíthetek.";
    if (i === 1 && uploading) errs.photoIds = "Még tart a fotók feltöltése – kérem, várjon pár másodpercet.";
    if (i === 2 && form.contactPreference === "email" && !form.email.trim()) errs.email = "E-mailes válaszhoz adja meg az e-mail-címét.";
    if (Object.keys(errs).length) {
      showErrors(errs);
      return false;
    }
    setErrors({});
    return true;
  };

  const go = (target: number) => {
    setFormError(null);
    setStep(target);
    requestAnimationFrame(() => {
      headingRef.current?.focus();
      headingRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  };

  const next = () => {
    if (!validateStep(step)) return;
    track("quote_step", String(step + 2));
    go(step + 1);
  };

  const submit = async () => {
    if (sending) return;
    if (!validateStep(2)) return;
    const body = { ...payload(), draftToken, sourcePath: sameOriginReferrerPath() ?? location.pathname, hp: form.hp, elapsedMs: Date.now() - openedAt.current };
    const check = quoteSchema.safeParse(body);
    if (!check.success) {
      showErrors(fieldErrors(check.error));
      return;
    }
    setSending(true);
    setFormError(null);
    try {
      const res = await fetch("/api/ajanlat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; reference?: string | null; error?: string; fields?: Record<string, string> };
      // Sikernek csak az számít, ha a szerver azonosítót is adott: az azonosító bizonyítja, hogy a kérés mentésre került.
      if (!res.ok || !json.ok || !json.reference) {
        if (json.fields) {
          const keys = Object.keys(json.fields);
          const target = keys.some((k) => ["services", "frequency"].includes(k)) ? 0 : keys.some((k) => ["settlement", "gardenSize", "message", "photoIds"].includes(k)) ? 1 : 2;
          if (target !== step) setStep(target);
          showErrors(json.fields);
        }
        setFormError(json.error ?? "Az ajánlatkérést most nem sikerült elküldeni. Kérjük, próbálja újra.");
        return;
      }
      try {
        sessionStorage.removeItem(STORE_KEY);
      } catch {
        /* szándékosan üres */
      }
      gaEvent("quote_submit");
      setSent({ reference: json.reference });
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    } catch {
      setFormError("Úgy tűnik, nincs internetkapcsolat. A kitöltött adatok megmaradtak – próbálja újra.");
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="rounded-3xl bg-white p-7 md:p-10" role="status">
        <CircleCheck aria-hidden size={44} className="text-lawn" />
        <h2 className="display-3 mt-4">Megkaptam, köszönöm!</h2>
        <p className="mt-4 max-w-[52ch] text-ink-soft">
          Átnézem, amit írt{photoIds.length ? " és a fotókat" : ""}, és a megadott elérhetőségen jelentkezem az ajánlattal vagy egy-két pontosító kérdéssel.
        </p>
        <p className="mt-5 inline-flex flex-wrap items-baseline gap-x-2 rounded-xl bg-mist px-4 py-3">
          <span className="text-ink-soft">Az ajánlatkérés azonosítója:</span>
          <strong className="text-lg tracking-wide">{sent.reference}</strong>
        </p>
        {SITE.phone && (
          <p className="mt-5">
            Sürgős? Hívjon:{" "}
            <a href={`tel:${SITE.phone}`} className="link">
              {formatPhone(SITE.phone)}
            </a>
          </p>
        )}
        <p className="mt-8">
          <Link href="/" className="btn btn-dark">
            Vissza a főoldalra
          </Link>
        </p>
      </div>
    );
  }

  const err = (key: string) =>
    errors[key] ? (
      <p id={`${key}-hiba`} data-field-error className="field-error" role="alert">
        {errors[key]}
      </p>
    ) : null;
  const invalid = (key: string) => (errors[key] ? { "aria-invalid": true as const, "aria-describedby": `${key}-hiba` } : {});

  return (
    <form
      noValidate
      aria-busy={!ready}
      onSubmit={(e) => {
        e.preventDefault();
        if (step < 2) next();
        else void submit();
      }}
      className="rounded-3xl bg-white/70 p-5 ring-1 ring-line sm:p-8 md:p-10"
    >
      {/* haladásjelző */}
      <ol className="flex gap-2" aria-label="Az ajánlatkérés lépései">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1" aria-current={i === step ? "step" : undefined}>
            <span className={`block h-1.5 rounded-full ${i <= step ? "bg-yew" : "bg-line"}`} />
            <span className={`mt-2 block text-sm ${i === step ? "font-semibold text-ink" : "text-ink-soft"}`}>
              <span className="sr-only">{i < step ? "Kész: " : ""}</span>
              {i + 1}. <span className={i === step ? "" : "hidden sm:inline"}>{label}</span>
            </span>
          </li>
        ))}
      </ol>

      <div ref={errorRef} tabIndex={-1} className="outline-none">
        {formError && (
          <p role="alert" className="mt-6 rounded-xl bg-danger/10 px-4 py-3 font-medium text-danger">
            {formError}
          </p>
        )}
      </div>

      {step === 0 && (
        <div className="mt-8">
          <h2 ref={headingRef} tabIndex={-1} className="display-3 outline-none">
            Miben segíthetek?
          </h2>
          <fieldset className="mt-6" {...invalid("services")}>
            <legend className="field-label">
              Milyen munkáról van szó? <span className="field-hint font-normal">Többet is választhat.</span>
            </legend>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
              {QUOTE_SERVICES.map((s) => (
                <Choice key={s.id} type="checkbox" name="services" value={s.id} checked={form.services.includes(s.id)} onChange={() => set("services", form.services.includes(s.id) ? form.services.filter((x) => x !== s.id) : [...form.services, s.id])}>
                  {s.label}
                </Choice>
              ))}
            </div>
            {err("services")}
          </fieldset>
          <fieldset className="mt-8" {...invalid("frequency")}>
            <legend className="field-label">Egyszeri vagy rendszeres?</legend>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
              {FREQUENCIES.map((f) => (
                <Choice key={f.id} type="radio" name="frequency" value={f.id} checked={form.frequency === f.id} onChange={() => set("frequency", f.id)}>
                  {f.label}
                </Choice>
              ))}
            </div>
            {err("frequency")}
          </fieldset>
        </div>
      )}

      {step === 1 && (
        <div className="mt-8">
          <h2 ref={headingRef} tabIndex={-1} className="display-3 outline-none">
            Meséljen a kertről
          </h2>
          <fieldset className="mt-6" {...invalid("settlement")}>
            <legend className="field-label">Hol van a kert?</legend>
            <div className="choice-wrap mt-2 sm:grid sm:grid-cols-3">
              {AREA_NAMES.map((name) => (
                <Choice key={name} type="radio" name="settlement" value={name} checked={form.settlementChoice === name} onChange={() => set("settlementChoice", name)}>
                  {name}
                </Choice>
              ))}
              <Choice type="radio" name="settlement" value={OTHER} checked={form.settlementChoice === OTHER} onChange={() => set("settlementChoice", OTHER)}>
                Máshol
              </Choice>
            </div>
            {form.settlementChoice === OTHER && (
              <div className="mt-3">
                <label htmlFor="telepules" className="field-label">
                  Település neve
                </label>
                <input id="telepules" className="input" autoComplete="address-level2" value={form.settlementOther} onChange={(e) => set("settlementOther", e.target.value)} {...invalid("settlement")} />
              </div>
            )}
            {err("settlement")}
          </fieldset>

          <fieldset className="mt-8">
            <legend className="field-label">
              Mekkora a kert? <span className="field-hint font-normal">Nem kötelező, elég becsülni.</span>
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {GARDEN_SIZES.map((g) => (
                <Choice key={g.id} type="radio" name="gardenSize" value={g.id} checked={form.gardenSize === g.id} onChange={() => set("gardenSize", g.id)}>
                  <span className="block leading-tight">{g.label}</span>
                  {g.hint && <span className="block text-sm font-normal leading-tight opacity-75">{g.hint}</span>}
                </Choice>
              ))}
            </div>
          </fieldset>

          <div className="mt-8">
            <span className="field-label">
              Fotók <span className="field-hint font-normal">Nem kötelező, de sokat segít a pontos ajánlathoz.</span>
            </span>
            <PhotoUploader draftToken={draftToken} photos={photos} setPhotos={setPhotos} />
            {err("photoIds")}
          </div>

          <div className="mt-8">
            <label htmlFor="uzenet" className="field-label">
              Mit kellene elvégezni? <span className="field-hint font-normal">{form.services.includes("egyeb") ? "Pár szóban." : "Nem kötelező."}</span>
            </label>
            <textarea id="uzenet" rows={4} maxLength={2000} className="input" placeholder="Például: kb. 30 méter tujasövény visszavágása, és kéthetente fűnyírás." value={form.message} onChange={(e) => set("message", e.target.value)} {...invalid("message")} />
            {err("message")}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="mt-8">
          <h2 ref={headingRef} tabIndex={-1} className="display-3 outline-none">
            Hol érem el?
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="nev" className="field-label">
                Név
              </label>
              <input id="nev" className="input" autoComplete="name" required value={form.name} onChange={(e) => set("name", e.target.value)} {...invalid("name")} />
              {err("name")}
            </div>
            <div>
              <label htmlFor="telefon" className="field-label">
                Telefonszám
              </label>
              <input id="telefon" className="input" type="tel" inputMode="tel" autoComplete="tel" required placeholder="06 30 123 4567" value={form.phone} onChange={(e) => set("phone", e.target.value)} {...invalid("phone")} />
              {err("phone")}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="email" className="field-label">
                E-mail-cím <span className="field-hint font-normal">{form.contactPreference === "email" ? "Erre küldöm a választ." : "Nem kötelező. Ha megadja, visszaigazolást is kap."}</span>
              </label>
              <input id="email" className="input" type="email" inputMode="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} {...invalid("email")} />
              {err("email")}
            </div>
          </div>

          <fieldset className="mt-7">
            <legend className="field-label">Hogyan válaszoljak?</legend>
            <div className="choice-wrap mt-2 sm:grid sm:grid-cols-3">
              {CONTACT_PREFERENCES.map((c) => (
                <Choice key={c.id} type="radio" name="contactPreference" value={c.id} checked={form.contactPreference === c.id} onChange={() => set("contactPreference", c.id)}>
                  {c.label}
                </Choice>
              ))}
            </div>
          </fieldset>

          {/* mézesbödön a robotoknak: ember nem látja, nem tölti ki */}
          <div className="absolute left-[-9999px]" aria-hidden>
            <label>
              Ezt a mezőt hagyja üresen
              <input tabIndex={-1} name="megerosites-x" autoComplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" value={form.hp} onChange={(e) => setForm((f) => ({ ...f, hp: e.target.value }))} />
            </label>
          </div>

          <div className="mt-7">
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-1 size-6 flex-none accent-yew" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} {...invalid("consent")} />
              <span className="text-[0.9375rem]">
                Hozzájárulok, hogy a megadott adataimat és a csatolt fotókat az ajánlatadás céljából kezeljék. Az{" "}
                <Link href="/adatkezeles" target="_blank" className="link">
                  adatkezelési tájékoztatót
                </Link>{" "}
                megismertem.
              </span>
            </label>
            {err("consent")}
          </div>
        </div>
      )}

      <div className="mt-9 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        {step > 0 ? (
          <button type="button" onClick={() => go(step - 1)} className="btn btn-outline">
            <ArrowLeft aria-hidden size={18} /> Vissza
          </button>
        ) : (
          <span />
        )}
        {step < 2 ? (
          <button type="submit" className="btn btn-dark sm:min-w-56" disabled={!ready}>
            Tovább
          </button>
        ) : (
          <button type="submit" className="btn btn-primary sm:min-w-64" disabled={sending} aria-disabled={sending}>
            {sending ? "Küldés…" : "Ajánlatkérés elküldése"}
          </button>
        )}
      </div>
      {step === 2 && <p className="field-hint mt-4 sm:text-right">Az ajánlatkérés ingyenes és nem jár kötelezettséggel.</p>}
    </form>
  );
}
