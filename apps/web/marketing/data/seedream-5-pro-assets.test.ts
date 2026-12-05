import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { publicRouteEntries } from "../../public-routes";
import { MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { seedream5ProPageCopy, seedream5ProSourceHrefs } from "./locales/seedream-5-pro-page";
import { getModelPageBySlug } from "./models";
import { seedream5ProAssets, seedream5ProOg } from "./seedream-5-pro-assets";
import { getSeedream5ProTryoutStarter } from "./seedream-5-pro-tryout-styles";

const serumPattern = /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼/i;
const retiredPaths = [
  "/model-profiles/seedream-5-pro-material.webp",
  "/model-profiles/seedream-5-pro-type.webp",
];

test("Seedream 5.0 Pro proofs are six published CDN assets with distinct subjects", () => {
  const assets = Object.values(seedream5ProAssets);
  assert.equal(assets.length, 6);
  assert.equal(new Set(assets.map((asset) => asset.src)).size, 6);
  assert.equal(seedream5ProOg, seedream5ProAssets.infographic);
  assert.equal(seedream5ProAssets.roomAnnotated.generated, false);
  assert.equal(assets.filter((asset) => asset.generated).length, 5);
  for (const asset of assets) {
    const published = marketingAssets[asset.src];
    assert.ok(published, asset.src);
    assert.equal(published.width, asset.width);
    assert.equal(published.height, asset.height);
    assert.equal(published.contentType, "image/webp");
    assert.ok(published.url.includes(asset.src));
    assert.equal(serumPattern.test(asset.src), false);
  }
  for (const src of retiredPaths) {
    assert.equal(
      assets.some((asset) => asset.src === src),
      false,
      src,
    );
  }
  const route = publicRouteEntries.find((entry) => entry.path === "seedream-5-pro");
  assert.equal(route?.module, "pages/public/seedream-5-pro.tsx");
});

test("Seedream 5.0 Pro copy stays localized, serum-free, and tied to the registry", () => {
  const model = IMAGE_MODEL_REGISTRY["seedream-5-pro"];
  assert.equal(model.maxImages, 1);
  assert.equal(model.supportsN, false);
  assert.deepEqual(model.supportedSizes, ["1K", "2K"]);
  assert.equal(model.maxReferenceImages, 10);
  const en = getModelPageBySlug("seedream-5-pro", "en");
  assert.ok(en);
  assert.equal(
    en.seo.title,
    "Seedream 5.0 Pro: Infographics, Multilingual Posters & Sketch Edits | Berryon",
  );
  const titleHead = en.seo.title.split(" | ")[0] ?? "";
  assert.ok(titleHead.length <= 70, `${titleHead.length}: ${titleHead}`);
  assert.match(en.seo.description, /Berryon canvas/);
  assert.match(en.seo.description, /Sign in/);
  assert.match(en.seo.description, /credits/);
  assert.match(en.seo.description, /infographic/i);
  assert.equal(en.relatedPrompts.length, 0);
  assert.deepEqual(
    en.referenceLinks.map((link) => link.href),
    [...seedream5ProSourceHrefs],
  );

  const zh = getModelPageBySlug("seedream-5-pro", "zh-CN");
  assert.ok(zh);
  assert.equal(zh.seo.title, "Seedream 5.0 Pro：信息图、多语言海报与草图标注编辑 | Berryon");
  assert.match(zh.seo.description, /画布/);
  assert.match(zh.seo.description, /登录/);
  assert.match(zh.seo.description, /积分/);

  for (const locale of MARKETING_LOCALES) {
    const page = getModelPageBySlug("seedream-5-pro", locale);
    const copy = seedream5ProPageCopy[locale];
    assert.ok(page);
    const blob = JSON.stringify({ page, copy });
    assert.equal(serumPattern.test(blob), false, locale);
    assert.equal(copy.nav.length, 4);
    assert.equal(copy.sources.map((source) => source.href).join(), seedream5ProSourceHrefs.join());
    assert.match(copy.overviewTitle, /1K/);
    assert.match(copy.overviewTitle, /2K/);
    assert.match(copy.overviewTitle, /10/);
    assert.equal(page.faqs.length >= 4, true);
    assert.equal(/最多四张|最大 4 枚|최대 4장|up to four/i.test(blob), false, locale);
    const starter = getSeedream5ProTryoutStarter(locale);
    assert.equal(starter.recommendedModel, "seedream-5-pro");
    assert.equal(serumPattern.test(starter.prompt), false);
    if (locale !== "en") {
      assert.notEqual(page.title, en.title);
      assert.notEqual(page.description, en.description);
      assert.notEqual(page.seo.title, en.seo.title);
      assert.notEqual(copy.evidenceTitle, seedream5ProPageCopy.en.evidenceTitle);
    }
  }
});
