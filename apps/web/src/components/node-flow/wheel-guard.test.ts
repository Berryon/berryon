import assert from "node:assert/strict";
import test from "node:test";
import { nodeFlowWheelGuard } from "./wheel-guard";

function wheel(deltaX: number, deltaY: number) {
  const event = new Event("wheel", { cancelable: true });
  Object.assign(event, { deltaX, deltaY, ctrlKey: false, metaKey: false });
  return event;
}

test("floating flow controls prevent horizontal navigation while preserving vertical scrolling", () => {
  const element = Object.assign(new EventTarget(), {
    scrollTop: 0,
    scrollLeft: 0,
    scrollHeight: 200,
    clientHeight: 100,
    scrollWidth: 100,
    clientWidth: 100,
  });
  const cleanup = nodeFlowWheelGuard(element as unknown as HTMLElement);
  const horizontal = wheel(25, 0);
  element.dispatchEvent(horizontal);
  assert.equal(horizontal.defaultPrevented, true);

  const vertical = wheel(0, 25);
  element.dispatchEvent(vertical);
  assert.equal(vertical.defaultPrevented, false);

  cleanup?.();
  const afterUnmount = wheel(25, 0);
  element.dispatchEvent(afterUnmount);
  assert.equal(afterUnmount.defaultPrevented, false);
});
