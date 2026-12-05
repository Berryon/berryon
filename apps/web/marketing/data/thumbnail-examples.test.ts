import assert from "node:assert/strict";
import test from "node:test";
import { thumbnailStyleSchema } from "@repo/shared";
import media from "../../../../packages/shared/src/config/public-media-assets.json";
import { MARKETING_LOCALES } from "../lib/i18n";
import { thumbnailAssets, thumbnailCopy } from "./locales/thumbnail";
import {
  getLocalizedThumbnailExamples,
  thumbnailExampleCopy,
  thumbnailExamples,
  thumbnailTitles,
} from "./locales/thumbnail-examples";

test("six thumbnail styles have three distinct credited photo pairs and published media", () => {
  assert.equal(thumbnailStyleSchema.options.length, 6);
  assert.equal(thumbnailExamples.length, 18);
  assert.equal(new Set(thumbnailExamples.map((example) => example.photoUrl)).size, 18);
  assert.equal(
    new Set(thumbnailExamples.flatMap((example) => [example.source, example.cover])).size,
    36,
  );
  for (const style of thumbnailStyleSchema.options) {
    assert.equal(thumbnailExamples.filter((example) => example.style === style).length, 3);
    for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
      assert.ok(thumbnailCopy[locale].styles[style]);
      assert.ok(thumbnailExampleCopy[locale].details[style]);
    }
  }
  for (const example of thumbnailExamples) {
    assert.equal(new URL(example.photoUrl).hostname, "unsplash.com");
    assert.ok(example.author);
    for (const kind of ["source", "cover"] as const) {
      const asset = media[example[kind] as keyof typeof media];
      assert.ok(asset);
      assert.ok("width" in asset && "height" in asset);
      assert.ok(asset.bytes <= 200000);
      assert.equal(asset.width, kind === "cover" ? example.width : example.sourceWidth);
      assert.equal(asset.height, kind === "cover" ? example.height : example.sourceHeight);
    }
  }
});

test("every locale has 18 localized covers sharing the same original photographs", () => {
  const allCovers = new Set<string>();
  for (const locale of MARKETING_LOCALES) {
    const localized = getLocalizedThumbnailExamples(locale);
    assert.equal(localized.length, 18);
    assert.equal(
      thumbnailAssets[locale],
      localized.find((item) => item.id === "04-conversation")?.cover,
    );
    for (const [index, example] of localized.entries()) {
      const original = thumbnailExamples[index];
      assert.equal(example.source, original.source);
      assert.equal(example.photoUrl, original.photoUrl);
      assert.equal(example.title, thumbnailTitles[example.id][locale]);
      assert.equal(
        example.cover,
        locale === original.baseLocale
          ? original.cover
          : original.cover.replace("-cover.webp", `-cover-${locale}.webp`),
      );
      const asset = media[example.cover as keyof typeof media];
      assert.ok(asset);
      assert.ok("width" in asset && "height" in asset);
      assert.equal(example.width, asset.width);
      assert.equal(example.height, asset.height);
      assert.ok(asset.bytes <= 200000);
      allCovers.add(example.cover);
    }
  }
  assert.equal(allCovers.size, 72);
});
