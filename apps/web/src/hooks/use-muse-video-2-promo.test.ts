import assert from "node:assert/strict";
import test from "node:test";
import { MUSE_VIDEO_2_PROMO_END_MS, MUSE_VIDEO_2_PROMO_START_MS } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { useMuseVideo2Promo } from "./use-muse-video-2-promo";

test("a restored tab rechecks the Muse rate even when its expiry timer was suspended", async (t) => {
  const dom = installDomTestGlobals();
  const { act, renderHook, cleanup } = await import("@testing-library/react");
  t.after(() => {
    cleanup();
    dom.restore();
  });
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: MUSE_VIDEO_2_PROMO_START_MS - 1 });
  const menu = renderHook(useMuseVideo2Promo);
  const composer = renderHook(useMuseVideo2Promo);
  assert.equal(menu.result.current, false);
  act(() => {
    t.mock.timers.tick(1);
  });
  assert.equal(menu.result.current, true);
  assert.equal(composer.result.current, true);
  menu.unmount();
  t.mock.timers.setTime(MUSE_VIDEO_2_PROMO_END_MS);
  assert.equal(composer.result.current, true);
  act(() => {
    window.dispatchEvent(new window.Event("pageshow"));
  });
  assert.equal(composer.result.current, false);
  composer.unmount();
  assert.equal(renderHook(useMuseVideo2Promo).result.current, false);
});
