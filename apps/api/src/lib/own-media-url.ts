import { mediaKeyFromUrl, mediaReferenceSchema } from "@repo/shared";
import { mediaCdnUrl } from "./media-url";
import { isSelfHostMode } from "./self-host-mode";

export function ownMediaKeyFromUrl(value: string): string | null {
  if (!mediaReferenceSchema.safeParse(value).success) return null;
  const url = new URL(value);
  const ownOrigin = url.origin === new URL(mediaCdnUrl("object")).origin;
  if (url.protocol === "http:" && !(ownOrigin && isSelfHostMode())) return null;
  if (url.port && !ownOrigin) return null;
  return mediaKeyFromUrl(value);
}
