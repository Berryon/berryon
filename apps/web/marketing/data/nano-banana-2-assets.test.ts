import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { MARKETING_LOCALES } from "../lib/i18n";
import { nanoBanana2PageCopy } from "./locales/nano-banana-2-page";
import { getModelPageBySlug } from "./models";
import {
  nanoBanana2Assets,
  nanoBanana2CompareSibling,
  nanoBanana2Still,
} from "./nano-banana-2-assets";

const serumPattern = /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼/i;
const englishTemplate =
  /Four jobs you can judge|One image\. Native wide and tall ratios|Describe a subject\. Pick a style/;

test("Nano Banana 2 gallery uses four distinct runs and keeps the GPT sibling out of that set", () => {
  const assets = Object.values(nanoBanana2Assets);
  assert.equal(assets.length, 4);
  assert.equal(new Set(assets.map((asset) => asset.src)).size, 4);
  assert.equal(new Set(assets.map((asset) => asset.requestId)).size, 4);
  assert.equal(nanoBanana2Still.src, "/home-capabilities/compare-nano-banana-2.webp");
  assert.equal(nanoBanana2Still, nanoBanana2Assets.yuzuSparklingTea);
  assert.equal(nanoBanana2Assets.cherrySneakers.src, "/nano-banana-2/cherry-red-sneakers.webp");
  assert.equal(nanoBanana2Assets.cherrySneakers.requestId, "task_01M34WWVFSPEC0X8MR405NV9HR");
  assert.equal(nanoBanana2Assets.synthDeskBanner.src, "/nano-banana-2/synth-desk-banner.webp");
  assert.equal(nanoBanana2Assets.synthDeskBanner.width, 2064);
  assert.equal(nanoBanana2Assets.synthDeskBanner.height, 512);
  assert.equal(
    nanoBanana2Assets.sculpturalLampStrip.src,
    "/nano-banana-2/sculptural-lamp-strip.webp",
  );
  assert.equal(nanoBanana2Assets.sculpturalLampStrip.width, 512);
  assert.equal(nanoBanana2Assets.sculpturalLampStrip.height, 2064);
  assert.ok(
    assets.every((asset) => asset.providerModel === "apimart/gemini-3.1-flash-image-preview"),
  );
  assert.equal(nanoBanana2CompareSibling.src, "/home-capabilities/compare-gpt-image-2.webp");
  assert.equal(nanoBanana2CompareSibling.providerModel, "apimart/gpt-image-2-official");
  assert.equal(
    new Set<string>(assets.map((asset) => asset.src)).has(nanoBanana2CompareSibling.src),
    false,
  );
  assert.equal(serumPattern.test(assets.map((asset) => asset.src).join(" ")), false);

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
    assert.equal(copy.compareGptLabel, "GPT Image 2");
    assert.equal(copy.nav.length, 3);
    assert.match(copy.items.banner.body, /4:1/);
    assert.match(copy.items.strip.body, /1:4/);
    assert.match(copy.facts[2]?.title ?? "", /1/);
    assert.equal(copy.facts[1]?.title, "apimart");
    if (locale !== "en") {
      assert.equal(
        englishTemplate.test(blob),
        false,
        `${locale} still carries the English template`,
      );
      assert.notEqual(page.description, getModelPageBySlug("nano-banana-2")?.description);
      assert.notEqual(page.title, getModelPageBySlug("nano-banana-2")?.title);
      assert.notEqual(copy.evidenceTitle, nanoBanana2PageCopy.en.evidenceTitle);
      assert.notEqual(copy.tryTitle, nanoBanana2PageCopy.en.tryTitle);
    }
  }
});
