import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeHtmlEntities,
  escapeXml,
  pageLastModified,
  withSectionLastModified,
} from "./sitemap-xml";

test("sitemap image titles are XML-escaped exactly once", () => {
  const htmlTitle = "AI Canvas &amp; Design Agent &#x27;beta&#x27; &lt;3 &#38; more";
  const decoded = decodeHtmlEntities(htmlTitle);
  assert.equal(decoded, "AI Canvas & Design Agent 'beta' <3 & more");
  assert.equal(escapeXml(decoded), "AI Canvas &amp; Design Agent 'beta' &lt;3 &amp; more");
  assert.equal(decodeHtmlEntities("Unknown &nbsp; stays"), "Unknown &nbsp; stays");
});

test("lastmod comes from the page's own modified date, never the build time", () => {
  const article =
    '<script type="application/ld+json">{"@type":"Article","datePublished":"2026-11-01","dateModified":"2026-11-18"}</script>';
  assert.equal(pageLastModified(article), "2026-11-18");

  const twoSchemas = `${article}<script>{"dateModified":"2026-11-20T08:00:00Z"}</script>`;
  assert.equal(pageLastModified(twoSchemas), "2026-11-20");

  const meta = '<meta property="article:modified_time" content="2026-10-06T12:00:00+08:00"/>';
  assert.equal(pageLastModified(meta), "2026-10-06");

  assert.equal(pageLastModified('<script>{"datePublished":"2026-11-01"}</script>'), null);
  assert.equal(pageLastModified('<script>{"dateModified":"soon"}</script>'), null);
});

test("a section index inherits its newest child's lastmod", () => {
  const pages = withSectionLastModified(
    [
      { route: "/blog", lastmod: null },
      { route: "/blog/a", lastmod: "2026-11-02" },
      { route: "/blog/b", lastmod: "2026-11-18" },
      { route: "/blogger", lastmod: "2026-12-01" },
      { route: "/tools", lastmod: null },
    ],
    ["/blog"],
  );
  assert.equal(pages.find((page) => page.route === "/blog")?.lastmod, "2026-11-18");
  assert.equal(pages.find((page) => page.route === "/tools")?.lastmod, null);
});
