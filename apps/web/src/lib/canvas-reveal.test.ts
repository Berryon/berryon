import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLShapeId } from "tldraw";
import { getRevealCamera, revealGenerationCard } from "./canvas-reveal.ts";

const viewport = { w: 1040, h: 868 };
const panel = { w: 620, h: 226 };

function onScreen(camera: { x: number; y: number; z: number }, card: { y: number; h: number }) {
  const top = (card.y + camera.y) * camera.z;
  return { top, panelBottom: top + card.h * camera.z + 16 + panel.h };
}

test("a card and panel that already fit stay where they are", () => {
  const card = { x: 300, y: 150, w: 360, h: 270 };
  assert.equal(getRevealCamera({ camera: { x: 0, y: 0, z: 1 }, card, viewport, panel }), null);
});

test("a card that fits but sits too low is moved without zooming", () => {
  const card = { x: 300, y: 600, w: 360, h: 270 };
  const next = getRevealCamera({ camera: { x: 0, y: 0, z: 1 }, card, viewport, panel });
  assert.equal(next?.z, 1);
  assert.equal(next?.x, 0);
  assert.equal(onScreen(next!, card).panelBottom, viewport.h - 100);
});

test("a tall video card zooms out until the panel is visible", () => {
  const card = { x: 340, y: 114, w: 360, h: 640 };
  const next = getRevealCamera({ camera: { x: 0, y: 0, z: 1 }, card, viewport, panel });
  assert.ok(next && next.z < 1);
  const { top, panelBottom } = onScreen(next, card);
  assert.ok(Math.abs(top - 96) < 0.001);
  assert.ok(panelBottom <= viewport.h - 100 + 0.001);
});

test("a docked chat panel is not counted as visible canvas", () => {
  const card = { x: 40, y: 100, w: 200, h: 200 };
  const camera = { x: 0, y: 0, z: 1 };
  const visible = { w: 1440, h: 868 };
  for (const covered of [
    { left: 400, right: 0 },
    { left: 0, right: 400 },
  ]) {
    const source = covered.left ? card : { ...card, x: 1200 };
    const next = getRevealCamera({ camera, card: source, viewport: visible, panel, covered });
    const center = (source.x + source.w / 2 + next!.x) * next!.z;
    assert.ok(center - panel.w / 2 >= covered.left + 16 - 0.001);
    assert.ok(center + panel.w / 2 <= visible.w - covered.right - 16 + 0.001);
  }
});

test("the hosted canvas never moves", () => {
  const editor = new Proxy({} as Editor, {
    get() {
      throw new Error("the editor was used");
    },
  });
  revealGenerationCard(editor, "shape:card" as TLShapeId, false);
});
