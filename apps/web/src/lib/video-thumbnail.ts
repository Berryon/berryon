/**
 * Video thumbnails rendered as `<video>` need a real first frame: with `preload="metadata"`
 * Chromium paints black until a seek happens. A `#t=0.1` media fragment makes the element seek
 * to the first decodable frame without downloading the whole clip. Existing fragments are kept
 * so signed URLs with their own parameters are never rewritten.
 */
export function videoFirstFrameUrl(url: string): string {
  if (!url) return url;
  const hashIndex = url.indexOf("#");
  if (hashIndex !== -1) {
    if (url.slice(hashIndex) === "#") return `${url.slice(0, hashIndex)}#t=0.1`;
    return url;
  }
  try {
    const parsed = new URL(url);
    parsed.hash = "t=0.1";
    return parsed.toString();
  } catch {
    return `${url}#t=0.1`;
  }
}
