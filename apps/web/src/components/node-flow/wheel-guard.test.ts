import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { nodeFlowWheelGuard } from "./wheel-guard";

test("film scrollers consume trackpad movement over nested controls without panning the canvas", async () => {
  const dom = installDomTestGlobals();
  try {
    for (const className of ["nf-timeline-list", "nf-storyboard-scroll"]) {
      const panel = document.createElement("div");
      const list = document.createElement("div");
      list.className = className;
      Object.defineProperties(list, { clientWidth: { value: 356 }, scrollWidth: { value: 892 } });
      const cell = document.createElement("button");
      list.append(cell);
      panel.append(list);
      const parent = document.createElement("div");
      parent.append(panel);
      document.body.append(parent);
      let bubbled = 0;
      parent.addEventListener("wheel", () => bubbled++);
      const detach = nodeFlowWheelGuard(panel);
      const wheel = (ctrlKey: boolean, cancelable = true) => {
        const event = new dom.window.WheelEvent("wheel", {
          bubbles: true,
          cancelable,
          deltaX: 500,
          deltaY: 5,
        });
        // happy-dom omits keyboard modifiers from WheelEvent.
        Object.defineProperty(event, "ctrlKey", { value: ctrlKey });
        cell.dispatchEvent(event as unknown as WheelEvent);
        assert.equal(event.defaultPrevented, cancelable);
      };
      wheel(false);
      assert.equal(list.scrollLeft, 500);
      assert.equal(list.scrollTop, 5);
      wheel(true);
      assert.equal(list.scrollLeft, 500);
      list.scrollLeft = 0;
      wheel(false, false);
      await new Promise(requestAnimationFrame);
      assert.equal(list.scrollLeft, 500);
      list.scrollLeft = 0;
      wheel(false, false);
      list.scrollLeft = 100;
      await new Promise(requestAnimationFrame);
      assert.equal(list.scrollLeft, 100, "native movement is not doubled");
      assert.equal(bubbled, 0);
      detach?.();
    }
  } finally {
    dom.restore();
  }
});
