import { expect, it } from "vitest";
import { imageDeliveryChargeMicroUsd, imageDeliveryCounts } from "./image-delivery";

it.each([
  [48_000, 4, 3, 36_000, 12_000],
  [24_000, 2, 1, 12_000, 12_000],
  [10_000, 3, 2, 6_666, 3_334],
  [48_000, 4, 4, 48_000, 0],
  [0, 4, 3, 0, 0],
  [24_000, 2, 3, 24_000, 0],
])(
  "settles %i micro-USD for %i requested and %i delivered",
  (reserved, n, k, charged, released) => {
    const actual = imageDeliveryChargeMicroUsd(reserved, imageDeliveryCounts(n, k));
    expect(actual).toBe(charged);
    expect(reserved - actual).toBe(released);
  },
);

it("excludes unknown counts and empty results from delivery settlement", () => {
  expect(imageDeliveryCounts(undefined, 1)).toBeNull();
  expect(imageDeliveryCounts(4, 0)).toBeNull();
});
