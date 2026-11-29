/**
 * Referenciák / galéria – KIZÁRÓLAG valódi munkák fotói kerülhetnek ide.
 *
 * Amíg a lista üres, a /referenciak oldal nincs a menüben és a sitemapben, a főoldalon pedig
 * nem jelenik meg a galéria-szakasz. Az első kép felvételével minden automatikusan bekapcsol.
 *
 * Új munka felvétele:
 *  1. a képeket másolja a public/referenciak/ mappába (JPEG, a hosszabb oldal kb. 1600 px);
 *  2. vegyen fel egy új elemet az alábbi listába (a szélességet és magasságot pixelben adja meg).
 * Előtte–utána pár: adja meg a `before` képet is.
 */
export interface GalleryImage {
  src: string;
  width: number;
  height: number;
  /** mit ábrázol a kép – képernyőolvasóknak és a keresőknek */
  alt: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  /** település, ha az ügyfél hozzájárult a megnevezéséhez */
  town?: string;
  /** a kapcsolódó szolgáltatás slugja (src/content/services.ts) */
  service?: string;
  description?: string;
  after: GalleryImage;
  before?: GalleryImage;
}

export const GALLERY: GalleryItem[] = [
  // Példa (törölje a megjegyzésjeleket, és írja át a valódi adatokra):
  // {
  //   id: "sovenyvagas-2026-05",
  //   title: "Túlnőtt tujasövény visszavágása",
  //   town: "Gyenesdiás",
  //   service: "sovenyvagas-metszes",
  //   description: "Három méter magas sövény visszavágása és formára igazítása.",
  //   before: { src: "/referenciak/soveny-elotte.jpg", width: 1600, height: 1200, alt: "Túlnőtt tujasövény a munka előtt" },
  //   after: { src: "/referenciak/soveny-utana.jpg", width: 1600, height: 1200, alt: "Formára nyírt tujasövény a munka után" },
  // },
];

export const hasGallery = () => GALLERY.length > 0;
