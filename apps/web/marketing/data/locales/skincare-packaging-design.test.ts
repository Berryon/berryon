import assert from "node:assert/strict";
import test from "node:test";
import { marketingAssets } from "../../lib/marketing-assets";
import { skincarePackagingCase as page } from "./skincare-packaging-design";

test("the skincare case uses seven distinct verified public images", () => {
  const images = [
    page.source,
    ...page.directions.map((direction) => direction.image),
    page.refined,
    page.hero,
    page.banner,
  ];
  assert.equal(images.length, 7);
  assert.equal(new Set(images.map((image) => image.src)).size, 7);
  for (const image of images) {
    const asset = marketingAssets[image.src];
    assert.ok(asset?.bytes > 0, image.src);
    assert.equal(asset.width, image.width, image.src);
    assert.equal(asset.height, image.height, image.src);
    assert.ok(image.alt && image.caption, image.src);
  }
});
