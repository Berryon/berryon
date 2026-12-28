import { mediaKeyFromUrl } from "@repo/shared";
import { isSelfHostLocalMediaUrl } from "../resolve-upstream-media-url";
import { type AgentImageResolver, redactInlineImageError } from "./remote-image-retry";

const MAX_INLINE_CHARS = 24 * 1024 * 1024;
const UNAVAILABLE_IMAGE = "[Image unavailable]";

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isLocalMedia(value: unknown): value is string {
  return (
    typeof value === "string" && isSelfHostLocalMediaUrl(value) && mediaKeyFromUrl(value) !== null
  );
}

function localImageUrl(part: JsonObject): string | null {
  let url: unknown;
  if (part.type === "input_image") url = part.image_url;
  if (part.type === "image_url" && isObject(part.image_url)) url = part.image_url.url;
  if (part.type === "image" && isObject(part.source) && part.source.type === "url")
    url = part.source.url;
  return isLocalMedia(url) ? url : null;
}

function inlinePart(part: JsonObject, dataUrl: string | null): JsonObject {
  if (!dataUrl) {
    const type = part.type === "input_image" ? "input_text" : "text";
    return { type, text: UNAVAILABLE_IMAGE };
  }
  if (part.type === "input_image") return { ...part, image_url: dataUrl };
  if (part.type === "image_url")
    return { ...part, image_url: { ...(part.image_url as JsonObject), url: dataUrl } };
  const [header = "", data = ""] = dataUrl.split(",", 2);
  const mediaType = header.replace(/^data:/, "").replace(/;base64$/, "");
  return { ...part, source: { type: "base64", media_type: mediaType, data } };
}

export async function inlineLocalImages(
  body: string,
  resolveImage: AgentImageResolver,
  signal?: AbortSignal,
): Promise<string> {
  const request: unknown = JSON.parse(body);
  const urls = new Set<string>();
  const collect = (value: unknown) => {
    if (Array.isArray(value)) for (const item of value) collect(item);
    if (!isObject(value)) return;
    const url = localImageUrl(value);
    if (url) urls.add(url);
    else for (const item of Object.values(value)) collect(item);
  };
  collect(request);
  if (urls.size === 0) return body;

  const images = new Map<string, string | null>();
  let remaining = MAX_INLINE_CHARS;
  for (const url of [...urls].reverse()) {
    signal?.throwIfAborted();
    const image = remaining > 0 ? await resolveImage(url, signal).catch(() => null) : null;
    remaining -= image?.length ?? 0;
    images.set(url, remaining >= 0 ? image : null);
  }
  signal?.throwIfAborted();

  const replace = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(replace);
    if (!isObject(value)) return value;
    const url = localImageUrl(value);
    if (url) return inlinePart(value, images.get(url) ?? null);
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replace(item)]));
  };
  return JSON.stringify(replace(request));
}

export function withLocalImages(
  transport: typeof fetch,
  resolveImage: AgentImageResolver,
): typeof fetch {
  return async (input, init) => {
    if (typeof init?.body !== "string") return transport(input, init);
    const body = await inlineLocalImages(init.body, resolveImage, init.signal ?? undefined);
    if (body === init.body) return transport(input, init);
    return redactInlineImageError(await transport(input, { ...init, body }));
  };
}
