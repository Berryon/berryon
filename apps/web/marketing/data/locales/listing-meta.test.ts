import assert from "node:assert/strict";
import test from "node:test";
import { productListingMeta } from "./listing-meta";
import { pageCopy } from "./pages";
import { uglyStylePageCopy } from "./ugly-style";

const locales = ["en", "zh-CN"] as const;

test("homepage and scribble descriptions use the product listing copy", () => {
  for (const locale of locales) {
    const listing = productListingMeta[locale];
    assert.equal(pageCopy[locale].home.seo.description, listing.description);
    assert.equal(pageCopy[locale].home.seo.socialDescription, listing.socialDescription);
    assert.equal(uglyStylePageCopy[locale].seoDescription, listing.description);
    assert.equal(uglyStylePageCopy[locale].seoSocialDescription, listing.socialDescription);
    assert.match(listing.description, /Agent/);
    assert.match(listing.socialDescription, /Agent/);
    assert.ok(listing.description.length <= 160);
  }

  assert.match(productListingMeta.en.description, /images and video/i);
  assert.match(productListingMeta.en.description, /scribble-to-image/i);
  assert.match(productListingMeta.en.description, /skills/i);
  assert.match(productListingMeta.en.socialDescription, /image\/video/);
  assert.match(productListingMeta.en.socialDescription, /skill/i);
  assert.match(productListingMeta["zh-CN"].description, /图片和视频/);
  assert.match(productListingMeta["zh-CN"].description, /技能/);
  assert.match(productListingMeta["zh-CN"].description, /涂鸦/);
  assert.match(productListingMeta["zh-CN"].socialDescription, /图片和视频/);
  assert.match(productListingMeta["zh-CN"].socialDescription, /技能/);
});
