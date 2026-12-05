import { type BrandFontId, getBrandFont } from "@repo/shared";

const loads = new Map<BrandFontId, Promise<void>>();

export function loadBrandFont(id: BrandFontId) {
  const existing = loads.get(id);
  if (existing) return existing;

  const font = getBrandFont(id);
  if (!font || typeof FontFace === "undefined") return Promise.resolve();

  const load = new FontFace(font.cssFamily, `url("${font.url}") format("woff2")`, {
    style: "normal",
    weight: font.weight,
  })
    .load()
    .then((face) => {
      document.fonts.add(face);
    })
    .catch((error) => {
      loads.delete(id);
      throw error;
    });

  loads.set(id, load);
  return load;
}
