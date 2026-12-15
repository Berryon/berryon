import assert from "node:assert/strict";
import test from "node:test";
import { computeNodeFlowChromeLayout, nodeFlowChromeStyle } from "./chrome-layout";

test("a narrow canvas stacks the viewport controls above the full-width collapsed film bar", () => {
  for (const width of [320, 390, 600]) {
    const layout = computeNodeFlowChromeLayout({
      width,
      height: 750,
      filmOpen: false,
      minimap: true,
    });
    assert.equal(layout.filmLeft, 16);
    assert.equal(layout.viewportBottom, layout.aboveFilm);
    assert.equal(layout.columnTop, 112);
    assert.equal(Reflect.get(nodeFlowChromeStyle(layout), "--nf-viewport-bottom"), "64px");
  }
});

test("1024 by 768 reserves space for the entire minimap and a usable docked panel", () => {
  const layout = computeNodeFlowChromeLayout({
    width: 1024,
    height: 768,
    filmOpen: true,
    minimap: true,
  });
  assert.equal(layout.minimapVisible, true);
  assert.equal(layout.viewportBottom, layout.aboveFilm);
  assert.equal(layout.minimapBottom - layout.viewportBottom, 48);
  assert.equal(layout.columnBottom - layout.minimapBottom, 158);
  assert.ok(768 - layout.columnTop - layout.columnBottom >= 248);
});
