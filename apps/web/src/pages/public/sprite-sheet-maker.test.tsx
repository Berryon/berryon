import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getBrowserImageToolPage } from "../../../marketing/data/browser-image-tools";
import { utilityDiscoveryCopy } from "../../../marketing/data/locales/tool-discovery-utilities";
import BrowserImageToolRoute, { meta } from "./browser-image-tool";

const pathname = "/sprite-sheet-maker";

test("sprite sheet maker leads with a free local atlas and keeps the packer honest", () => {
  const page = getBrowserImageToolPage("sprite-sheet-maker");
  assert.ok(page);
  assert.equal(page.title, "Free Online Sprite Sheet Maker");
  assert.equal(page.seo.title, "Sprite Sheet Maker | Free Online PNG Atlas + JSON");
  assert.ok(page.seo.title.length <= 60);
  assert.ok(page.seo.description.length <= 160);
  assert.match(page.seo.description, /PNG, JPG, or WebP/);
  assert.match(page.seo.description, /local in your browser/);
  assert.deepEqual(page.related, ["batch-image-cropper", "image-resizer", "split-image"]);

  const html = renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [pathname] },
      createElement(BrowserImageToolRoute),
    ),
  );

  assert.match(html, /<h1[^>]*>Free Online Sprite Sheet Maker<\/h1>/);
  assert.equal((html.match(/data-testid="sprite-sheet-proof"/g) ?? []).length, 1);
  assert.equal((html.match(/Robot walk frame \d+ of 8/g) ?? []).length, 8);
  assert.match(html, /02 \/ PNG ATLAS/);
  assert.match(html, /03 \/ LOOP/);
  assert.match(html, /does not generate walk cycles or video/);
  assert.ok(html.includes('data-testid="sprite-sheet-maker"'));
  assert.match(html, /Is this sprite sheet maker free and online\?/);
  assert.match(html, /Do my frames stay on this device\?/);
  assert.match(html, /Does it create walk cycles or AI motion\?/);
  assert.match(html, /Is a sprite sheet generator the same thing\?/);
  assert.match(html, /does not invent poses, walk cycles, or video/);
  assert.match(html, /not an engine preset/);
  assert.ok(html.includes('href="/batch-image-cropper"'));
  assert.ok(html.includes('href="/image-tools"'));
  assert.ok(html.includes('href="/normal-map-generator"'));
  const pageCopy = [
    page.title,
    page.description,
    page.seo.title,
    page.seo.description,
    ...page.examples.flatMap((example) => [example.title, example.body]),
    ...page.faqs.flatMap((faq) => [faq.question, faq.answer]),
  ].join("\n");
  assert.equal(/Kling|Hailuo|AI video generation|AI animation/.test(pageCopy), false);
  assert.match(html, /<h2[^>]*>Game atlas<\/h2>/);
  assert.match(html, /<h2[^>]*>Strips<\/h2>/);
  assert.match(html, /<h2[^>]*>JSON coordinates<\/h2>/);
  assert.match(html, /<h2[^>]*>Animation timing<\/h2>/);

  const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]) ?? [];
  assert.ok(metadata.some((entry) => "title" in entry && entry.title === page.seo.title));
  assert.ok(
    metadata.some(
      (entry) =>
        "name" in entry && entry.name === "description" && entry.content === page.seo.description,
    ),
  );
  assert.ok(
    metadata.some(
      (entry) =>
        "rel" in entry &&
        entry.rel === "canonical" &&
        entry.href === "https://berryon.ai/sprite-sheet-maker",
    ),
  );
  const alternates = metadata.filter((entry) => "rel" in entry && entry.rel === "alternate");
  assert.equal(alternates.length, 2);
  for (const entry of alternates) {
    if (!("href" in entry)) continue;
    assert.equal(entry.href, "https://berryon.ai/sprite-sheet-maker");
  }

  for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
    const [label, body] = utilityDiscoveryCopy[locale]["sprite-sheet-maker"];
    assert.ok(label.length > 0);
    assert.match(body, /JSON|坐标/);
  }
});
