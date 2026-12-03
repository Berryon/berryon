import assert from "node:assert/strict";
import test from "node:test";
import type { AgentSkillCatalogEntry } from "@repo/shared";
import { i18n, i18nReady } from "@/i18n";
import { formatSkillRequirements, resolveSkillPreviewSamples } from "./skill-preview-dialog";

const oilPaintingSkill: AgentSkillCatalogEntry = {
  id: "photo-to-oil-painting",
  version: "1",
  category: "style",
  title: "Oil Painting",
  description: "Rich brushwork and layered pigment.",
  recommended: false,
  order: 2,
  cover: null,
  samples: [],
  inputs: [
    {
      key: "photo",
      kind: "image",
      label: { en: "Source photo", "zh-CN": "原图" },
      min: 0,
      max: 1,
      mediaTypes: ["image/png", "image/jpeg", "image/webp"],
    },
  ],
  slots: [{ key: "result", name: { en: "Result", "zh-CN": "结果" }, count: 1 }],
  taskDraft: {
    revision: 1,
    template: { en: "Paint {{photo}}", "zh-CN": "画 {{photo}}" },
    placeholders: { photo: { en: "[photo]", "zh-CN": "[照片]" } },
  },
};

const listingPackSkill: AgentSkillCatalogEntry = {
  id: "product-listing-pack",
  version: "1",
  category: "ecommerce",
  title: "Product listing pack",
  description: "Five square listing images.",
  recommended: true,
  order: -4,
  cover: {
    assetKey: "/guides/skincare-packaging-design/product-hero.webp",
    alt: { en: "Source product photo", "zh-CN": "产品原图" },
  },
  samples: [
    {
      assetKey: "/guides/skincare-packaging-design/product-hero.webp",
      alt: { en: "Source product photo", "zh-CN": "产品原图" },
      kind: "input",
      slot: "hero",
    },
  ],
  inputs: [
    {
      key: "photo",
      kind: "image",
      label: { en: "Product photo", "zh-CN": "产品照" },
      min: 1,
      max: 1,
      mediaTypes: ["image/png", "image/jpeg", "image/webp"],
    },
    {
      key: "points",
      kind: "text",
      label: { en: "Selling point", "zh-CN": "卖点" },
      min: 2,
      max: 2,
      maxLength: 80,
    },
  ],
  slots: [
    { key: "hero", name: { en: "White-background hero", "zh-CN": "白底主图" }, count: 1 },
    { key: "claim", name: { en: "Selling point", "zh-CN": "卖点图" }, count: 4 },
  ],
  taskDraft: {
    revision: 1,
    template: { en: "Make listing", "zh-CN": "做套图" },
    placeholders: {},
  },
};

test("resolveSkillPreviewSamples returns before/after pairs for style skills and single samples for packs", () => {
  const styleSamples = resolveSkillPreviewSamples(oilPaintingSkill, "zh-CN");
  assert.ok(styleSamples.length >= 2);
  assert.equal(styleSamples[0]?.kind, "pair");
  if (styleSamples[0]?.kind === "pair") {
    assert.ok(styleSamples[0].beforeSrc.length > 0);
    assert.ok(styleSamples[0].afterSrc.length > 0);
  }

  const gameCameraSamples = resolveSkillPreviewSamples(
    {
      ...oilPaintingSkill,
      id: "game-camera",
      title: "Game Camera",
      cover: {
        assetKey: "/game-camera/mountain-hiker-after.webp",
        alt: { en: "Game Camera", "zh-CN": "游戏相机" },
        crop: "cover",
      },
    },
    "zh-CN",
  );
  assert.equal(gameCameraSamples.length, 2);
  assert.equal(gameCameraSamples[0]?.kind, "pair");
  assert.equal(gameCameraSamples[1]?.kind, "pair");

  const packSamples = resolveSkillPreviewSamples(listingPackSkill, "en");
  assert.equal(packSamples.length, 1);
  assert.equal(packSamples[0]?.kind, "single");
});

test("formatSkillRequirements formats optional style photo and multi-role deliverable inputs", async () => {
  await i18nReady;
  await i18n.loadLanguages(["en", "zh-CN"]);
  await i18n.loadNamespaces("projects");

  await i18n.changeLanguage("en");
  const tEn = i18n.getFixedT("en", "projects");
  assert.equal(formatSkillRequirements(oilPaintingSkill, "en", tEn), "1 photo (optional)");
  assert.equal(
    formatSkillRequirements(listingPackSkill, "en", tEn),
    "Product photo · Selling point × 2",
  );

  await i18n.changeLanguage("zh-CN");
  const tZh = i18n.getFixedT("zh-CN", "projects");
  assert.equal(formatSkillRequirements(oilPaintingSkill, "zh-CN", tZh), "1 张照片（可选）");
  assert.equal(formatSkillRequirements(listingPackSkill, "zh-CN", tZh), "产品照 · 卖点 × 2");
});
