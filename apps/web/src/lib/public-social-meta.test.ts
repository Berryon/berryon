import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { commonCopy } from "../../marketing/data/locales/common";
import { MARKETING_LOCALES } from "../../marketing/lib/i18n";
import { meta as thumbnailMeta } from "../pages/public/ai-thumbnail-generator";
import { createPublicPageMeta } from "./public-page-meta";
import { getDefaultSocialImageMeta } from "./public-social-meta";

function value(meta: ReturnType<typeof getDefaultSocialImageMeta>, key: string) {
  const item = meta.find((item) =>
    "property" in item ? item.property === key : "name" in item && item.name === key,
  );
  return item && "content" in item ? item.content : undefined;
}

test("default social cards use localized 1200x630 PNGs and alt text", () => {
  for (const locale of MARKETING_LOCALES) {
    const meta = getDefaultSocialImageMeta(locale);
    const image = `https://berryon.ai/assets/og/canvas-agent-v3-${locale}.png`;
    assert.equal(value(meta, "og:image"), image);
    assert.equal(value(meta, "twitter:image"), image);
    assert.equal(value(meta, "og:image:width"), "1200");
    assert.equal(value(meta, "og:image:height"), "630");
    assert.equal(value(meta, "og:image:type"), "image/png");
    assert.equal(value(meta, "og:image:alt"), commonCopy[locale].socialImageAlt);
    assert.equal(value(meta, "twitter:image:alt"), commonCopy[locale].socialImageAlt);

    const filename = `../../public/assets/og/canvas-agent-v3-${locale}.png`;
    assert.ok(existsSync(new URL(filename, import.meta.url)), `${filename} must exist`);
    const png = readFileSync(new URL(filename, import.meta.url));
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
  }
  assert.equal(
    value(getDefaultSocialImageMeta(), "og:image"),
    value(getDefaultSocialImageMeta("en"), "og:image"),
  );
});

test("public page metadata chooses the locale from the URL; custom images stay custom", () => {
  const meta = createPublicPageMeta({
    canonicalPath: "/tools",
    description: "Tools",
    title: "Tools",
  });
  const localized =
    meta({ location: { pathname: "/ja/tools" } } as Parameters<typeof meta>[0]) ?? [];
  assert.equal(value(localized, "og:image"), "https://berryon.ai/assets/og/canvas-agent-v3-ja.png");
  assert.equal(value(localized, "og:locale"), "ja_JP");

  const custom = createPublicPageMeta({
    canonicalPath: "/custom",
    description: "Custom",
    imagePath: "/custom.webp",
    title: "Custom",
  });
  const customMeta =
    custom({ location: { pathname: "/ko/custom" } } as Parameters<typeof custom>[0]) ?? [];
  assert.match(String(value(customMeta, "og:image")), /custom\.webp$/);
  assert.equal(value(customMeta, "twitter:image"), value(customMeta, "og:image"));
  assert.equal(value(customMeta, "og:image:width"), undefined);
  assert.equal(value(customMeta, "og:image:alt"), undefined);
});

test("noindex public routes can omit hreflang alternates while keeping canonical", () => {
  const meta = createPublicPageMeta({
    canonicalPath: "/preview-only",
    description: "Preview page",
    includeAlternateLinks: false,
    title: "Preview",
  });
  const entries =
    meta({ location: { pathname: "/zh-CN/preview-only" } } as Parameters<typeof meta>[0]) ?? [];
  assert.ok(
    entries.some(
      (item) =>
        "tagName" in item &&
        item.rel === "canonical" &&
        item.href === "https://berryon.ai/zh-CN/preview-only",
    ),
  );
  assert.equal(
    entries.some((item) => "tagName" in item && item.rel === "alternate"),
    false,
  );

  for (const pathname of ["/ai-thumbnail-generator", "/zh-CN/ai-thumbnail-generator"]) {
    const entries =
      thumbnailMeta({ location: { pathname } } as Parameters<typeof thumbnailMeta>[0]) ?? [];
    assert.ok(
      entries.some(
        (item) => "name" in item && item.name === "robots" && item.content === "noindex,nofollow",
      ),
    );
    assert.ok(
      entries.some(
        (item) =>
          "tagName" in item &&
          item.rel === "canonical" &&
          item.href === `https://berryon.ai${pathname}`,
      ),
    );
    assert.equal(
      entries.some((item) => "tagName" in item && item.rel === "alternate"),
      false,
      `${pathname} noindex preview must omit hreflang alternates`,
    );
  }
});
