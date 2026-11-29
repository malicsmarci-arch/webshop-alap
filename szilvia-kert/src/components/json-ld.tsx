/** Strukturált adat beágyazása. A `<` karaktert kódoljuk, hogy a tartalom ne tudjon kilépni a script-elemből. */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
