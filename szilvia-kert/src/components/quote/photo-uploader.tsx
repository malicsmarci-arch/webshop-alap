"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RotateCw, X } from "lucide-react";
import { PHOTO_RULES } from "@/lib/quote";
import { track } from "@/lib/track";

export interface PhotoItem {
  key: string;
  name: string;
  status: "preparing" | "uploading" | "done" | "error";
  progress: number;
  previewUrl?: string;
  serverId?: string;
  error?: string;
  /** a feltöltendő (már kicsinyített) adat – hiba esetén újrapróbálható */
  blob?: Blob;
}

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const EXT_OK = /\.(jpe?g|png|webp|heic|heif)$/i;

/**
 * Kicsinyítés a böngészőben, feltöltés ELŐTT: egy 10–15 MB-os telefonos fotóból néhány száz kB lesz,
 * így mobilneten is gyors és megbízható a feltöltés. A HEIC-képet (iPhone) a Safari itt alakítja JPEG-gé.
 */
async function shrink(file: File): Promise<Blob> {
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    source = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("decode"));
      };
      img.src = url;
    });
  }
  const w = source.width;
  const h = source.height;
  const scale = Math.min(1, PHOTO_RULES.maxEdge / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ("close" in source) source.close();
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.85));
}

/** Átmeneti hiba (megszakadt kapcsolat, csonka feltöltés, szerverhiba): érdemes automatikusan újrapróbálni. */
class TransientUploadError extends Error {}

function upload(blob: Blob, name: string, draftToken: string, onProgress: (pct: number) => void): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("draftToken", draftToken);
    form.append("file", blob, name.replace(/\.[^.]+$/, "") + ".jpg");
    xhr.open("POST", "/api/ajanlat/foto");
    xhr.timeout = 90_000;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let json: { id?: string; error?: string; code?: string } = {};
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        /* nem JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300 && json.id) resolve({ id: json.id });
      else if (xhr.status >= 500 || json.code === "incomplete") reject(new TransientUploadError(json.error || "A feltöltés nem sikerült. Próbálja újra."));
      else reject(new Error(json.error || "A feltöltés nem sikerült. Próbálja újra."));
    };
    xhr.onerror = () => reject(new TransientUploadError("Nincs internetkapcsolat, vagy megszakadt a feltöltés. Próbálja újra."));
    xhr.ontimeout = () => reject(new Error("A feltöltés túl sokáig tartott. Próbálja újra, ha jobb a térerő."));
    xhr.send(form);
  });
}

export function PhotoUploader({ draftToken, photos, setPhotos }: { draftToken: string; photos: PhotoItem[]; setPhotos: React.Dispatch<React.SetStateAction<PhotoItem[]>> }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  // a memóriában tartott előnézetek felszabadítása, ha a komponens megszűnik
  useEffect(() => () => photosRef.current.forEach((p) => p.previewUrl && URL.revokeObjectURL(p.previewUrl)), []);

  const patch = useCallback((key: string, change: Partial<PhotoItem>) => setPhotos((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p))), [setPhotos]);

  const send = useCallback(
    async (key: string, blob: Blob, name: string) => {
      patch(key, { status: "uploading", progress: 0, error: undefined });
      // átmeneti hibánál egyszer magától újrapróbálja – a látogató ebből jó esetben semmit nem vesz észre
      for (let attempt = 1; ; attempt++) {
        try {
          const { id } = await upload(blob, name, draftToken, (progress) => patch(key, { progress }));
          patch(key, { status: "done", progress: 100, serverId: id });
          track("photo_upload");
          return;
        } catch (e) {
          if (e instanceof TransientUploadError && attempt < 2) {
            patch(key, { progress: 0 });
            await new Promise((r) => setTimeout(r, 800));
            continue;
          }
          patch(key, { status: "error", error: e instanceof Error ? e.message : "A feltöltés nem sikerült." });
          return;
        }
      }
    },
    [draftToken, patch],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      setNotice(null);
      const free = PHOTO_RULES.maxCount - photosRef.current.length;
      const problems: string[] = [];
      if (files.length > free) problems.push(`Legfeljebb ${PHOTO_RULES.maxCount} fotó csatolható – ${free > 0 ? `az első ${free} került be.` : "előbb töröljön egyet."}`);
      for (const file of files.slice(0, Math.max(0, free))) {
        const typeOk = file.type ? ALLOWED.includes(file.type) : EXT_OK.test(file.name);
        if (!typeOk) {
          problems.push(`„${file.name}”: csak fénykép csatolható (JPEG, PNG, WebP vagy HEIC).`);
          continue;
        }
        if (file.size > PHOTO_RULES.maxOriginalBytes) {
          problems.push(`„${file.name}”: túl nagy fájl (legfeljebb 25 MB).`);
          continue;
        }
        const key = crypto.randomUUID();
        setPhotos((list) => [...list, { key, name: file.name, status: "preparing", progress: 0 }]);
        let blob: Blob;
        try {
          blob = await shrink(file);
        } catch {
          // a böngésző nem tudta megnyitni (pl. HEIC asztali Chrome-ban): az eredetit csak akkor küldjük, ha a szerver biztosan kezeli
          if (["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= PHOTO_RULES.maxUploadBytes) blob = file;
          else {
            patch(key, { status: "error", error: "Ezt a képet a böngészője nem tudja megnyitni. Mentse el JPEG-ként, vagy készítsen róla képernyőfotót." });
            continue;
          }
        }
        patch(key, { blob, previewUrl: URL.createObjectURL(blob) });
        void send(key, blob, file.name);
      }
      if (problems.length) setNotice(problems.join(" "));
    },
    [patch, send, setPhotos],
  );

  const remove = (p: PhotoItem) => {
    if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
    setPhotos((list) => list.filter((x) => x.key !== p.key));
    if (p.serverId) void fetch(`/api/ajanlat/foto/${p.serverId}`, { method: "DELETE", headers: { "x-draft-token": draftToken } }).catch(() => undefined);
  };

  const full = photos.length >= PHOTO_RULES.maxCount;
  const done = photos.filter((p) => p.status === "done").length;
  const busy = photos.some((p) => p.status === "preparing" || p.status === "uploading");

  return (
    <div>
      <input
        ref={inputRef}
        id="fotok"
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Fotók kiválasztása"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void addFiles(files);
        }}
      />
      <button
        type="button"
        disabled={full}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void addFiles(Array.from(e.dataTransfer.files));
        }}
        className={`flex w-full items-center gap-4 rounded-2xl border-2 border-dashed px-5 py-5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${dragging ? "border-yew bg-mist" : "border-balaton-deep bg-white hover:bg-mist"}`}
      >
        <span className="grid size-12 flex-none place-items-center rounded-full bg-yew text-white">
          <Camera aria-hidden size={22} />
        </span>
        <span>
          <span className="block font-semibold">{photos.length ? "További fotó hozzáadása" : "Fotók hozzáadása a kertről"}</span>
          <span id="fotok-segitseg" className="field-hint block">
            Legfeljebb {PHOTO_RULES.maxCount} kép. Telefonról most is lefényképezheti.
          </span>
        </span>
      </button>

      {notice && (
        <p role="alert" className="field-error">
          {notice}
        </p>
      )}

      {photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4" aria-label="Csatolt fotók">
          {photos.map((p, i) => (
            <li key={p.key} className="relative aspect-square overflow-hidden rounded-xl bg-mist">
              {p.previewUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- helyi (blob:) előnézet, nem optimalizálható
                <img src={p.previewUrl} alt={`${i + 1}. csatolt fotó: ${p.name}`} className="size-full object-cover" />
              )}
              {(p.status === "preparing" || p.status === "uploading") && (
                <div className="absolute inset-0 grid place-items-center bg-yew/55 text-white">
                  <div className="w-3/4 text-center">
                    <span className="text-sm font-semibold">{p.status === "preparing" ? "Előkészítés…" : `${p.progress}%`}</span>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/30" role="progressbar" aria-label={`${p.name} feltöltése`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.progress}>
                      <div className="h-full bg-primrose transition-[width]" style={{ width: `${p.status === "preparing" ? 4 : p.progress}%` }} />
                    </div>
                  </div>
                </div>
              )}
              {p.status === "error" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-danger/90 p-2 text-center text-white">
                  <span className="text-xs font-semibold leading-tight">Nem sikerült</span>
                  {p.blob && (
                    <button type="button" onClick={() => p.blob && void send(p.key, p.blob, p.name)} className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink">
                      <RotateCw aria-hidden size={12} /> Újra
                    </button>
                  )}
                </div>
              )}
              <button type="button" onClick={() => remove(p)} aria-label={`${i + 1}. fotó eltávolítása (${p.name})`} className="absolute right-1 top-1 grid size-9 place-items-center rounded-full bg-ink/75 text-white hover:bg-ink">
                <X aria-hidden size={17} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {photos.some((p) => p.status === "error" && p.error) && (
        <p role="alert" className="field-error">
          {photos.find((p) => p.status === "error")?.error}
        </p>
      )}

      <p aria-live="polite" className="sr-only">
        {busy ? "Fotók feltöltése folyamatban." : photos.length ? `${done} fotó feltöltve.` : ""}
      </p>
    </div>
  );
}
