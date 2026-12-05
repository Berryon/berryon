import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { publicRouteEntries } from "../../public-routes";
import { MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { seedream5LitePageCopy, seedream5LiteSourceHrefs } from "./locales/seedream-5-lite-page";
import { getModelPageBySlug } from "./models";
import { seedream5LiteAssets, seedream5LiteOg } from "./seedream-5-lite-assets";
import { getSeedream5LiteTryoutStarter } from "./seedream-5-lite-tryout-styles";

const serumPattern = /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼/i;
const retiredPaths = [
  "/model-profiles/seedream-5-lite-layout.webp",
  "/model-profiles/seedream-5-lite-room.webp",
];
const slogan = "Turn detailed instructions into visual structure.";

test("Seedream 5.0 Lite proofs are six published CDN assets with distinct subjects", () => {
  const assets = Object.values(seedream5LiteAssets);
  assert.equal(assets.length, 6);
  assert.equal(new Set(assets.map((asset) => asset.src)).size, 6);
  assert.equal(seedream5LiteOg, seedream5LiteAssets.mindmap);
  assert.equal(seedream5LiteAssets.deskAnnotated.generated, false);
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
  const route = publicRouteEntries.find((entry) => entry.path === "seedream-5-lite");
  assert.equal(route?.module, "pages/public/seedream-5-lite.tsx");
  assert.equal(publicRouteEntries.filter((entry) => entry.path === "seedream-5-lite").length, 1);
});

test("Seedream 5.0 Lite copy stays localized, serum-free, and tied to the registry", () => {
  const model = IMAGE_MODEL_REGISTRY["seedream-5-lite"];
  assert.equal(model.maxImages, 4);
  assert.equal(model.supportsN, true);
  assert.deepEqual(model.supportedSizes, ["2K", "3K"]);
  assert.equal(model.maxReferenceImages, undefined);
  const en = getModelPageBySlug("seedream-5-lite", "en");
  assert.ok(en);
  assert.equal(
    en.seo.title,
    "Seedream 5.0 Lite: Layouts, Multilingual Type & Sketch Edits | Berryon",
  );
  const titleHead = en.seo.title.split(" | ")[0] ?? "";
  assert.ok(titleHead.length <= 70, `${titleHead.length}: ${titleHead}`);
  assert.match(en.seo.description, /Berryon canvas/);
  assert.match(en.seo.description, /Sign in/);
  assert.match(en.seo.description, /credits/);
  assert.match(en.seo.description, /Berryon runs/);
  assert.equal(en.relatedPrompts.length, 0);
  assert.equal(en.faqs.length, 4);
  assert.deepEqual(
    en.referenceLinks.map((link) => link.href),
    [...seedream5LiteSourceHrefs],
  );

  const zh = getModelPageBySlug("seedream-5-lite", "zh-CN");
  assert.ok(zh);
  assert.equal(zh.seo.title, "Seedream 5.0 Lite：版式、多语言文字与草图标注 | Berryon");
  assert.match(zh.seo.description, /画布/);
  assert.match(zh.seo.description, /登录/);
  assert.match(zh.seo.description, /积分/);
  assert.match(zh.description, /成片/);

  for (const locale of MARKETING_LOCALES) {
    const page = getModelPageBySlug("seedream-5-lite", locale);
    const copy = seedream5LitePageCopy[locale];
    assert.ok(page);
    const blob = JSON.stringify({ page, copy });
    assert.equal(serumPattern.test(blob), false, locale);
    assert.equal(blob.includes(slogan), false, locale);
    assert.equal(copy.nav.length, 4);
    assert.equal(copy.editSteps.length, 3);
    assert.equal(copy.sources.map((source) => source.href).join(), seedream5LiteSourceHrefs.join());
    assert.match(copy.overviewTitle, /2K/);
    assert.match(copy.overviewTitle, /3K/);
    assert.match(copy.overviewTitle, /4/);
    assert.equal(page.faqs.length, 4);
    assert.match(copy.proofCaption, /Seedream 5\.0 Lite|成片|生成|결과/);
    assert.equal(
      /ByteDance official example|官方示例|公式例|공식 예시/.test(copy.proofCaption),
      false,
    );
    const starter = getSeedream5LiteTryoutStarter(locale);
    assert.equal(starter.recommendedModel, "seedream-5-lite");
    assert.equal(serumPattern.test(starter.prompt), false);
    if (locale !== "en") {
      assert.notEqual(page.title, en.title);
      assert.notEqual(page.description, en.description);
      assert.notEqual(page.seo.title, en.seo.title);
      assert.notEqual(copy.evidenceTitle, seedream5LitePageCopy.en.evidenceTitle);
    }
  }
});
