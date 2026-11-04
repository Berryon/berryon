/**
 * Cover helper for video thumbnails (VI02).
 *
 * Thumbnail <video> elements preload metadata only, so Chromium paints a black frame until a
 * seek happens. Appending a media fragment (`#t=0.1`) makes the element seek to the first
 * decodable frame, giving a real cover without decoding the whole clip. Existing fragments are
 * preserved so signed URLs with their own parameters are never rewritten.
 */
export function nodeFlowVideoThumbnailUrl(url: string): string {
  if (!url) return url;
  const hashIndex = url.indexOf("#");
  if (hashIndex !== -1) {
    // An empty fragment carries no seek target; non-empty fragments are preserved as-is.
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
