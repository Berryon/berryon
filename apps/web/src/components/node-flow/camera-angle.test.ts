import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
  CAMERA_LIMITS,
  clampDistance,
  describeCamera,
  dragCamera,
  projectCamera,
  wrapHorizontal,
} from "./camera-angle";

const camera = { horizontal: 45, vertical: 0, distance: 100 };

test("the camera is described in words", () => {
  assert.deepEqual(describeCamera(camera), {
    side: "right",
    degrees: 45,
    height: "eye",
    shot: "medium",
  });
  assert.equal(describeCamera({ ...camera, horizontal: 0 }).side, "front");
  assert.equal(describeCamera({ ...camera, horizontal: -180 }).side, "back");
  assert.equal(describeCamera({ ...camera, vertical: -30 }).height, "low");
  assert.equal(describeCamera({ ...camera, vertical: 90 }).height, "top");
  assert.equal(describeCamera({ ...camera, distance: 50 }).shot, "close");
});

test("the horizontal angle wraps around the subject", () => {
  assert.equal(wrapHorizontal(180), 180);
  assert.equal(wrapHorizontal(185), -175);
  assert.equal(wrapHorizontal(-185), 175);
  assert.equal(wrapHorizontal(0), 0);
});

test("the camera is drawn on the side it films from", () => {
  assert.ok(projectCamera({ ...camera, horizontal: 90 }).x > 0.4);
  assert.ok(projectCamera({ ...camera, horizontal: -90 }).x < -0.4);
  assert.equal(projectCamera({ ...camera, horizontal: 180 }).behind, true);
  assert.equal(projectCamera({ ...camera, horizontal: 0 }).behind, false);
  assert.ok(projectCamera({ ...camera, vertical: 60 }).y < projectCamera(camera).y);
});

test("dragging always stays on values the tool accepts", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: -2000, max: 2000 }),
      fc.integer({ min: -900, max: 900 }),
      (dx, dy) => {
        const next = dragCamera(camera, dx, dy);
        for (const axis of ["horizontal", "vertical"] as const) {
          assert.ok(next[axis] >= CAMERA_LIMITS[axis].min && next[axis] <= CAMERA_LIMITS[axis].max);
          assert.equal(Math.abs(next[axis] % CAMERA_LIMITS.step), 0);
        }
      },
    ),
  );
  assert.equal(clampDistance(500), 200);
});
