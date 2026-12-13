import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyPinFrameFlip,
  getPinImageLayout,
  imagePointToLocal,
  imagePointToScreen,
  localToImagePoint,
  type PinImageLayout,
  type ShapePageTransform,
  screenToImagePoint,
} from "./image-pin-geometry";

const close = (actual: { x: number; y: number } | null, expected: { x: number; y: number }) => {
  assert.ok(actual, "expected a point");
  assert.ok(Math.abs(actual.x - expected.x) < 1e-9, `x ${actual.x} != ${expected.x}`);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-9, `y ${actual.y} != ${expected.y}`);
};

const poster = getPinImageLayout({
  size: { w: 400, h: 500 },
  natural: { w: 1600, h: 2000 },
  mode: { kind: "native" },
});
const upright: ShapePageTransform = { x: 100, y: 50, rotation: 0 };

function roundTrip(
  point: { x: number; y: number },
  transform: ShapePageTransform,
  layout: PinImageLayout,
  camera: { x: number; y: number; z: number },
) {
  const origin = { x: 320, y: 64 };
  const screen = imagePointToScreen({ point, camera, origin, transform, layout });
  return screenToImagePoint({ screen, camera, origin, transform, layout });
}

describe("image pin geometry", () => {
  it("maps the same source pixel at any canvas zoom and pan", () => {
    const pin = { x: 0.282887, y: 0.713623 };
    for (const camera of [
      { x: 0, y: 0, z: 1 },
      { x: -240, y: 130, z: 0.25 },
      { x: 812, y: -77, z: 3.5 },
    ]) {
      close(roundTrip(pin, upright, poster, camera), pin);
    }
    // A click at the image center is the source center regardless of the camera.
    const camera = { x: -240, y: 130, z: 0.25 };
    const center = { x: (100 + 200 + camera.x) * camera.z, y: (50 + 250 + camera.y) * camera.z };
    close(screenToImagePoint({ screen: center, camera, transform: upright, layout: poster }), {
      x: 0.5,
      y: 0.5,
    });
  });

  it("is independent of the displayed shape scale", () => {
    const small = getPinImageLayout({
      size: { w: 160, h: 200 },
      natural: { w: 1600, h: 2000 },
      mode: { kind: "native" },
    });
    close(localToImagePoint({ x: 40, y: 150 }, small), { x: 0.25, y: 0.75 });
    close(localToImagePoint({ x: 100, y: 375 }, poster), { x: 0.25, y: 0.75 });
  });

  it("maps a cropped shape into the full original image", () => {
    const cropped = getPinImageLayout({
      size: { w: 200, h: 200 },
      natural: { w: 1600, h: 2000 },
      crop: { topLeft: { x: 0.25, y: 0.5 }, bottomRight: { x: 0.75, y: 0.9 } },
      mode: { kind: "native" },
    });
    close(localToImagePoint({ x: 0, y: 0 }, cropped), { x: 0.25, y: 0.5 });
    close(localToImagePoint({ x: 200, y: 200 }, cropped), { x: 0.75, y: 0.9 });
    close(localToImagePoint({ x: 100, y: 100 }, cropped), { x: 0.5, y: 0.7 });
    close(roundTrip({ x: 0.6, y: 0.8 }, upright, cropped, { x: 10, y: 10, z: 2 }), {
      x: 0.6,
      y: 0.8,
    });
  });

  it("reflects a horizontal crop across the full source image", () => {
    const layout = getPinImageLayout({
      size: { w: 200, h: 100 },
      natural: { w: 1600, h: 400 },
      crop: { topLeft: { x: 0, y: 0 }, bottomRight: { x: 0.5, y: 1 } },
      flipX: true,
      mode: { kind: "native" },
    });
    const local = { x: 100, y: 25 };
    const point = { x: 0.75, y: 0.25 };

    close(localToImagePoint(local, layout), point);
    assert.deepEqual(imagePointToLocal(point, layout), { ...local, visible: true });
    assert.equal(imagePointToLocal({ x: 0.25, y: 0.25 }, layout).visible, false);
    assert.equal(localToImagePoint({ x: 201, y: 25 }, layout), null);
  });

  it("keeps the source pixel on a vertically flipped crop edge visible", () => {
    const layout = getPinImageLayout({
      size: { w: 200, h: 200 },
      natural: { w: 1600, h: 2000 },
      crop: { topLeft: { x: 0.25, y: 0.1 }, bottomRight: { x: 0.75, y: 0.5 } },
      flipY: true,
      mode: { kind: "native" },
    });
    const local = { x: 50, y: 0 };
    const point = { x: 0.375, y: 0.9 };

    close(localToImagePoint(local, layout), point);
    const marker = imagePointToLocal(point, layout);
    close(marker, local);
    assert.equal(marker.visible, true);
    assert.equal(imagePointToLocal({ x: 0.375, y: 0.45 }, layout).visible, false);
  });

  it("maps a crop flipped on both axes through shape resize, rotation, and canvas pan and zoom", () => {
    const transform = { x: 600, y: 100, rotation: Math.PI / 2 };
    const camera = { x: -240, y: 130, z: 0.5 };
    const origin = { x: 320, y: 64 };
    const point = { x: 0.75, y: 0.8125 };
    for (const { size, screen } of [
      { size: { w: 240, h: 120 }, screen: { x: 485, y: 209 } },
      { size: { w: 120, h: 60 }, screen: { x: 492.5, y: 194 } },
    ]) {
      const layout = getPinImageLayout({
        size,
        natural: { w: 1600, h: 1600 },
        crop: { topLeft: { x: 0.125, y: 0.125 }, bottomRight: { x: 0.625, y: 0.375 } },
        flipX: true,
        flipY: true,
        mode: { kind: "native" },
      });
      const input = { transform, camera, origin, layout };

      close(screenToImagePoint({ ...input, screen }), point);
      const marker = imagePointToScreen({ ...input, point });
      close(marker, screen);
      assert.equal(marker.visible, true);
      assert.equal(imagePointToScreen({ ...input, point: { x: 0.75, y: 0.5 } }).visible, false);
      assert.equal(screenToImagePoint({ ...input, screen: { x: 503, y: screen.y } }), null);
    }
  });

  it("follows shape rotation", () => {
    const quarterTurn: ShapePageTransform = { x: 600, y: 100, rotation: Math.PI / 2 };
    // Local (x, y) lands at page (600 - y, 100 + x) after a 90 degree turn.
    const page = { x: 600 - 500 * 0.75, y: 100 + 400 * 0.25 };
    close(
      screenToImagePoint({
        screen: page,
        camera: { x: 0, y: 0, z: 1 },
        transform: quarterTurn,
        layout: poster,
      }),
      { x: 0.25, y: 0.75 },
    );
    const tilted: ShapePageTransform = { x: -30, y: 900, rotation: -0.7 };
    close(roundTrip({ x: 0.1626, y: 0.6668 }, tilted, poster, { x: 50, y: -400, z: 0.6 }), {
      x: 0.1626,
      y: 0.6668,
    });
  });

  it("accounts for flips and letterboxed fitting", () => {
    const flipped = getPinImageLayout({
      size: { w: 400, h: 500 },
      natural: { w: 1600, h: 2000 },
      flipX: true,
      mode: { kind: "native" },
    });
    close(localToImagePoint({ x: 100, y: 125 }, flipped), { x: 0.75, y: 0.25 });

    const contained = getPinImageLayout({
      size: { w: 500, h: 500 },
      natural: { w: 1600, h: 2000 },
      mode: { kind: "contain", alignX: 0.5, alignY: 0.5 },
    });
    // 400 x 500 image centered in a 500 x 500 box: 50 px empty bands on the left and right.
    assert.equal(localToImagePoint({ x: 25, y: 250 }, contained), null);
    close(localToImagePoint({ x: 50, y: 0 }, contained), { x: 0, y: 0 });
    close(localToImagePoint({ x: 250, y: 250 }, contained), { x: 0.5, y: 0.5 });
  });

  it("rejects clicks outside the visible shape", () => {
    assert.equal(localToImagePoint({ x: -1, y: 10 }, poster), null);
    assert.equal(localToImagePoint({ x: 10, y: 501 }, poster), null);
  });

  it("accounts for outer menu flips on native, contained and cropped images", () => {
    const flipped = applyPinFrameFlip(poster, { flipX: true, flipY: true });
    close(localToImagePoint({ x: 100, y: 125 }, flipped), { x: 0.75, y: 0.75 });
    close(roundTrip({ x: 0.25, y: 0.75 }, upright, flipped, { x: 0, y: 0, z: 1 }), {
      x: 0.25,
      y: 0.75,
    });

    const contained = applyPinFrameFlip(
      getPinImageLayout({
        size: { w: 500, h: 500 },
        natural: { w: 1600, h: 2000 },
        mode: { kind: "contain", alignX: 0.5, alignY: 0.5 },
      }),
      { flipX: true, flipY: false },
    );
    assert.equal(localToImagePoint({ x: 25, y: 250 }, contained), null);
    close(localToImagePoint({ x: 50, y: 0 }, contained), { x: 1, y: 0 });
    close(localToImagePoint({ x: 450, y: 500 }, contained), { x: 0, y: 1 });

    const croppedFlipped = applyPinFrameFlip(
      getPinImageLayout({
        size: { w: 200, h: 100 },
        natural: { w: 400, h: 200 },
        crop: { topLeft: { x: 0, y: 0 }, bottomRight: { x: 0.5, y: 1 } },
        mode: { kind: "native" },
      }),
      { flipX: true, flipY: false },
    );
    close(localToImagePoint({ x: 0, y: 50 }, croppedFlipped), { x: 0.5, y: 0.5 });
    close(localToImagePoint({ x: 200, y: 50 }, croppedFlipped), { x: 0, y: 0.5 });
    close(roundTrip({ x: 0.125, y: 0.25 }, upright, croppedFlipped, { x: 10, y: -5, z: 1.5 }), {
      x: 0.125,
      y: 0.25,
    });

    const doubleFlipped = applyPinFrameFlip(
      getPinImageLayout({
        size: { w: 200, h: 100 },
        natural: { w: 400, h: 200 },
        crop: { topLeft: { x: 0.5, y: 0 }, bottomRight: { x: 1, y: 1 } },
        flipX: true,
        mode: { kind: "native" },
      }),
      { flipX: true, flipY: false },
    );
    close(localToImagePoint({ x: 0, y: 50 }, doubleFlipped), { x: 0, y: 0.5 });
    close(localToImagePoint({ x: 200, y: 50 }, doubleFlipped), { x: 0.5, y: 0.5 });
  });
});
