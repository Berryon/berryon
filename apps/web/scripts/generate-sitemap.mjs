import fs from "node:fs";
import path from "node:path";
import { SITE_BASE_URL as SITE_URL } from "../marketing/lib/routes.ts";
import {
  decodeHtmlEntities,
  escapeXml,
  pageLastModified,
  withSectionLastModified,
} from "../marketing/lib/sitemap-xml.ts";

const outputDirectory = path.resolve(import.meta.dirname, "../build/client");

function readMeta(html, key, value) {
  const tag = new RegExp(`<meta\\b[^>]*${key}="${value}"[^>]*>`, "i").exec(html)?.[0];
  if (!tag) return null;
  return /content="([^"]*)"/i.exec(tag)?.[1] ?? null;
}

const FIRST_PARTY_IMAGE_HOSTS = new Set([
  new URL(SITE_URL).host,
  "img.berryon.ai",
  "cdn.berryon.ai",
]);

function isIndexableSitemapImage(loc) {
  let parsed;
  try {
    parsed = new URL(loc);
  } catch {
    return false;
  }
  if (!FIRST_PARTY_IMAGE_HOSTS.has(parsed.host)) return false;
  if (parsed.pathname.toLowerCase().endsWith(".svg")) return false;
  return true;
}

/** The example image a page shows first; it is also the OG image. */
function pageImages(html) {
  const image = readMeta(html, "property", "og:image");
  if (!image) return [];
  const loc = image.startsWith("http") ? image : `${SITE_URL}${image}`;
  if (!isIndexableSitemapImage(loc)) return [];
  const rawTitle = /<title>([^<]*)<\/title>/i.exec(html)?.[1];
  return [{ loc: decodeHtmlEntities(loc), title: rawTitle ? decodeHtmlEntities(rawTitle) : null }];
}

function getIndexablePages(directory) {
  return fs
    .globSync("**/index.html", { cwd: directory })
    .filter((relativePath) => {
      const html = fs.readFileSync(path.join(directory, relativePath), "utf8");
      const canonical = html.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
      const route = relativePath.replace(/\/?index\.html$/, "");
      const url = route ? `${SITE_URL}/${route}` : SITE_URL;
      return (
        !html.includes('name="robots" content="noindex,nofollow"') &&
        canonical?.replace(/\/$/, "") === url
      );
    })
    .map((relativePath) => {
      const route = relativePath.replace(/\/?index\.html$/, "");
      const html = fs.readFileSync(path.join(directory, relativePath), "utf8");
      return {
        route: route ? `/${route}` : "/",
        images: pageImages(html),
        lastmod: pageLastModified(html),
      };
    })
    .sort((a, b) => a.route.localeCompare(b.route));
}

const SECTION_INDEX_ROUTES = ["/blog"];

const pages = withSectionLastModified(getIndexablePages(outputDirectory), SECTION_INDEX_ROUTES);
if (!pages.some((page) => page.route === "/") || pages.length < 2) {
  throw new Error("Prerender output does not contain the expected indexable public routes");
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
  ...pages.map((page) => {
    const loc = escapeXml(`${SITE_URL}${page.route === "/" ? "" : page.route}`);
    const lastmod = page.lastmod ? `<lastmod>${page.lastmod}</lastmod>` : "";
    if (page.images.length === 0) return `  <url><loc>${loc}</loc>${lastmod}</url>`;
    const images = page.images
      .map((image) => {
        const title = image.title ? `<image:title>${escapeXml(image.title)}</image:title>` : "";
        return `<image:image><image:loc>${escapeXml(image.loc)}</image:loc>${title}</image:image>`;
      })
      .join("");
    return `  <url><loc>${loc}</loc>${lastmod}${images}</url>`;
  }),
  "</urlset>",
  "",
].join("\n");

const sitemapIndex = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  `  <sitemap><loc>${SITE_URL}/sitemap-0.xml</loc></sitemap>`,
  "</sitemapindex>",
  "",
].join("\n");

fs.writeFileSync(path.join(outputDirectory, "sitemap-0.xml"), sitemap);
fs.writeFileSync(path.join(outputDirectory, "sitemap-index.xml"), sitemapIndex);
const imageCount = pages.reduce((total, page) => total + page.images.length, 0);
const lastmodCount = pages.filter((page) => page.lastmod).length;
console.log(
  `[sitemap] wrote ${pages.length} indexable routes with ${imageCount} images and ${lastmodCount} lastmod dates`,
);
