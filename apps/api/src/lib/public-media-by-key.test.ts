import { publicMediaAssets } from "@repo/shared";
import { expect, it } from "vitest";
import { publicResources } from "./public-media-by-key";

it("looks up published asset metadata by object key only", () => {
  const asset = publicMediaAssets["/gpt-image-25/lamp-sketch.webp"];
  const path = new URL(asset.url).pathname;
  expect(publicResources.get(path.slice(1))).toEqual(asset);
  expect(publicResources.has(asset.url)).toBe(false);
  expect(publicResources.has("projects/private/image.png")).toBe(false);
});
