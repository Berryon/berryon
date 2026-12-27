import { inspirationImageUrlSchema, inspirationPreviewsSchema } from "@repo/shared";

const cacheKey = "berryon:inspiration-previews:v1";
const entries = new Map<string, { url: string; until: number }>();
let loaded = false;
function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const values = JSON.parse(sessionStorage.getItem(cacheKey) ?? "[]");
    for (const [id, value] of values.slice(-80)) {
      const url = inspirationImageUrlSchema.safeParse(value.url);
      if (url.success && Number.isFinite(value.until) && value.until > Date.now())
        entries.set(id, { url: url.data, until: value.until });
    }
  } catch {}
}

export function rememberInspirationPreviews(data: unknown) {
  const parsed = inspirationPreviewsSchema.safeParse(data);
  if (!parsed.success) return;
  load();
  const until = Date.now() + 7 * 24 * 3600 * 1000;
  for (const { id, url } of parsed.data) entries.set(id, { url, until });
  for (const [id, v] of entries) if (entries.size > 80 || v.until < Date.now()) entries.delete(id);
  try {
    sessionStorage.setItem(cacheKey, JSON.stringify([...entries]));
  } catch {}
}
export function inspirationPreview(id: string) {
  load();
  const entry = entries.get(id);
  return entry && entry.until > Date.now() ? entry.url : undefined;
}
