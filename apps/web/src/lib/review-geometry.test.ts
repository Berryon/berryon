import assert from "node:assert/strict";
import test from "node:test";
import { fitReviewCamera } from "./review-geometry";

test("review follow preserves center and fits the entire owner viewport", () => {
  const camera = { x: -100, y: -50, z: 2, pageId: "page:1", screenWidth: 1000, screenHeight: 500 };
  const fitted = fitReviewCamera(camera, 500, 500);
  assert.equal(fitted.z, 1);
  assert.equal(500 / fitted.z / 2 - fitted.x, 350);
  assert.equal(500 / fitted.z / 2 - fitted.y, 175);
  assert.deepEqual(fitReviewCamera(camera, 1000, 500), { x: -100, y: -50, z: 2 });
});
