import fs from "node:fs";
import path from "node:path";
import { SITE_BASE_URL as SITE_URL } from "../marketing/lib/routes.ts";

const outputDirectory = path.resolve(import.meta.dirname, "../build/client");

function getIndexablePaths(directory) {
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
      return route ? `/${route}` : "/";
    })
    .sort();
}

function escapeXml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

const paths = getIndexablePaths(outputDirectory);
if (!paths.includes("/") || paths.length < 2) {
  throw new Error("Prerender output does not contain the expected indexable public routes");
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...paths.map(
    (route) => `  <url><loc>${escapeXml(`${SITE_URL}${route === "/" ? "" : route}`)}</loc></url>`,
  ),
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
console.log(`[sitemap] wrote ${paths.length} indexable routes`);
