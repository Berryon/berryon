import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import BrowserImageToolRoute, { meta } from "./browser-image-tool";

test("image-resizer adds a Shopify FAQ beside its existing FAQs and preparation tools", () => {
  const pathname = "/image-resizer";
  const html = renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [pathname] },
      createElement(BrowserImageToolRoute),
    ),
  );

  assert.equal((html.match(/<summary[^>]*>[^<]*Shopify[^<]*<\/summary>/g) ?? []).length, 1);
  assert.match(html, /Can I keep the original aspect ratio\?/);
  assert.match(html, /Does resizing require login\?/);
  assert.ok(html.includes('href="/batch-image-cropper"'));
  assert.ok(html.includes('href="/image-compressor"'));
  assert.ok(html.includes('data-testid="browser-image-tool-workbench"'));
  assert.match(html, /<h1[^>]*>Image Resizer<\/h1>/);

  const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]) ?? [];
  assert.ok(
    metadata.some(
      (entry) =>
        "title" in entry && entry.title === "Image Resizer Online | Resize Images in Your Browser",
    ),
  );
  assert.ok(
    metadata.some(
      (entry) =>
        "name" in entry &&
        entry.name === "description" &&
        entry.content ===
          "Resize images locally by pixels or percentage. Batch resize PNG, JPG, and WebP files without upload or credits.",
    ),
  );
  assert.ok(
    metadata.some(
      (entry) =>
        "rel" in entry &&
        entry.rel === "canonical" &&
        entry.href === "https://berryon.ai/image-resizer",
    ),
  );
});
