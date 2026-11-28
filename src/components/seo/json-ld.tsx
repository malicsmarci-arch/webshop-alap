/** JSON-LD strukturált adat. A `<` karaktert escape-eljük, hogy ne lehessen scriptet lezárni. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
