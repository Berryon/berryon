import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { MARKETING_LOCALES } from "../lib/i18n";
import { nanoBanana2PageCopy } from "./locales/nano-banana-2-page";
import { getModelPageBySlug } from "./models";
import {
  nanoBanana2CompareSibling,
  nanoBanana2GalleryFrames,
  nanoBanana2Still,
} from "./nano-banana-2-assets";

const serumPattern = /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼/i;
const englishTemplate =
  /Use it when speed matters more than batch volume|What is actually useful about this model|The registered route is single-output|Not a background-removal model/;

test("Nano Banana 2 gallery reuses the published yuzu still and does not invent other runs", () => {
  assert.equal(nanoBanana2Still.src, "/home-capabilities/compare-nano-banana-2.webp");
  assert.equal(nanoBanana2Still.width, 1200);
  assert.equal(nanoBanana2Still.height, 900);
  assert.equal(nanoBanana2Still.providerModel, "apimart/gemini-3.1-flash-image-preview");
  assert.equal(nanoBanana2CompareSibling.src, "/home-capabilities/compare-gpt-image-2.webp");
  assert.equal(nanoBanana2CompareSibling.providerModel, "apimart/gpt-image-2-official");
  assert.notEqual(nanoBanana2Still.src, nanoBanana2CompareSibling.src);
  assert.equal(nanoBanana2GalleryFrames.length, 3);
  assert.deepEqual(
    nanoBanana2GalleryFrames.map((frame) => frame.kind),
    ["run", "crop-preview", "crop-preview"],
  );
  assert.equal(serumPattern.test(nanoBanana2Still.src + nanoBanana2CompareSibling.src), false);

  const model = IMAGE_MODEL_REGISTRY["nano-banana-2"];
  assert.equal(model.provider, "apimart");
  assert.equal(model.maxImages, 1);
  const ratios: readonly string[] = model.supportedAspectRatios;
  for (const ratio of ["1:4", "4:1", "1:8", "8:1"]) {
    assert.ok(ratios.includes(ratio), ratio);
  }
});

test("Nano Banana 2 page copy stays localized, serum-free, and aligned with official links", () => {
  const links = getModelPageBySlug("nano-banana-2")?.referenceLinks.map((link) => link.href);
  assert.ok(links);
  for (const locale of MARKETING_LOCALES) {
    const copy = nanoBanana2PageCopy[locale];
    const page = getModelPageBySlug("nano-banana-2", locale);
    assert.ok(page);
    const blob = JSON.stringify({ copy, page });
    assert.equal(serumPattern.test(blob), false, `${locale} leaked serum copy`);
    assert.deepEqual(
      copy.sources.map((source) => source.href),
      links,
    );
    assert.deepEqual(
      copy.related.map((link) => link.href),
      ["/gpt-image-2-vs-nano-banana-2", "/gpt-image-2", "/nano-banana-pro", "/app"],
    );
    assert.match(copy.figures.published.caption, /Berryon/);
    assert.match(copy.figures.banner.caption, /4:1/);
    assert.match(copy.figures.strip.caption, /1:4/);
    assert.equal(copy.figures.banner.caption.includes(copy.figures.published.caption), false);
    assert.match(copy.outputsValue, /1/);
    if (locale !== "en") {
      assert.equal(
        englishTemplate.test(blob),
        false,
        `${locale} still carries the English template`,
      );
      assert.notEqual(page.description, getModelPageBySlug("nano-banana-2")?.description);
      assert.notEqual(page.limits[0]?.body, getModelPageBySlug("nano-banana-2")?.limits[0]?.body);
    }
  }
});
