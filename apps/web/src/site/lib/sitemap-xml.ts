/**
 * Pure helpers for `scripts/generate-sitemap.mjs`, which reads prerendered HTML.
 * Kept free of TS-only runtime syntax so Node can load this file directly.
 */

const HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** Decode the entities React emits in text and attributes, so XML escaping happens once. */
export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] === "#") {
      const codePoint =
        body[1]?.toLowerCase() === "x"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : entity;
    }
    return HTML_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

export function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function toW3cDate(value: string): string | null {
  const trimmed = value.trim();
  if (DATE_ONLY.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

/**
 * The page's own last-modified date: the newest JSON-LD `dateModified` or
 * `article:modified_time` it declares. Pages without one get no `<lastmod>`,
 * because a build timestamp would tell crawlers every page changed on every deploy.
 */
export function pageLastModified(html: string): string | null {
  const candidates = [
    ...html.matchAll(/"dateModified"\s*:\s*"([^"]+)"/g),
    ...html.matchAll(/<meta\b[^>]*property="article:modified_time"[^>]*content="([^"]+)"/gi),
  ]
    .map((match) => toW3cDate(match[1] ?? ""))
    .filter((date): date is string => date !== null);
  return candidates.length > 0 ? (candidates.sort().at(-1) ?? null) : null;
}

/** An index page changes whenever one of its children does, e.g. `/blog` and `/blog/*`. */
export function withSectionLastModified<T extends { route: string; lastmod: string | null }>(
  pages: readonly T[],
  sections: readonly string[],
): T[] {
  return pages.map((page) => {
    if (page.lastmod || !sections.includes(page.route)) return page;
    const childDates = pages
      .filter((child) => child.route.startsWith(`${page.route}/`) && child.lastmod)
      .map((child) => child.lastmod as string)
      .sort();
    return { ...page, lastmod: childDates.at(-1) ?? null };
  });
}
