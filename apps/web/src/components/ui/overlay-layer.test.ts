import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OverlayLayer, useOverlayLayer } from "./overlay-layer";

test("nested portals clear the owning layer and reserve a modal backdrop", () => {
  function Probe() {
    const child = useOverlayLayer({ color: "red", zIndex: 50 });
    assert.deepEqual(child.style, { color: "red", zIndex: 401 });
    assert.equal(child.backdrop, undefined);
    const modal = useOverlayLayer(undefined, true);
    assert.equal(modal.layer, 402);
    assert.equal(modal.backdrop?.zIndex, 401);
    assert.equal(useOverlayLayer({ zIndex: 600 }).layer, 600);
    return null;
  }
  renderToStaticMarkup(createElement(OverlayLayer.Provider, { value: 400 }, createElement(Probe)));
});

test("page-level portals without an explicit layer keep their CSS stacking", () => {
  function Probe() {
    assert.equal(useOverlayLayer().style, undefined);
    assert.deepEqual(useOverlayLayer({ zIndex: 600 }, true).backdrop, { zIndex: 599 });
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
});

test("submenus and nested non-modal layers chain increments from their parent layer", () => {
  function SubmenuProbe() {
    const submenu = useOverlayLayer();
    assert.equal(submenu.layer, 402);
    assert.deepEqual(submenu.style, { zIndex: 402 });
    return null;
  }
  function MenuProbe() {
    const menu = useOverlayLayer();
    assert.equal(menu.layer, 401);
    return createElement(OverlayLayer.Provider, { value: menu.layer }, createElement(SubmenuProbe));
  }
  renderToStaticMarkup(
    createElement(OverlayLayer.Provider, { value: 400 }, createElement(MenuProbe)),
  );
});
