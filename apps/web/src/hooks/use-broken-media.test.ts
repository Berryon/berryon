import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useBrokenMedia } = await import("./use-broken-media");
afterEach(cleanup);
after(() => dom.restore());

test("a source that failed is dropped, and a new source gets its own chance", () => {
  const { result, rerender } = renderHook(({ src }) => useBrokenMedia(src), {
    initialProps: { src: "a" as string | null },
  });
  assert.equal(result.current.src, "a");
  act(() => result.current.onError());
  assert.equal(result.current.src, undefined);
  rerender({ src: "b" });
  assert.equal(result.current.src, "b");
  rerender({ src: null });
  assert.equal(result.current.src, undefined);
});
