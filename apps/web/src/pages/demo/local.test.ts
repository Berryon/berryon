import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { useDraft } = await import("./local");
after(() => {
  cleanup();
  dom.restore();
});

test("unavailable IndexedDB keeps the two guest drafts separate for the life of the tab", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    get() {
      throw new Error("blocked");
    },
  });
  try {
    const design = renderHook(() => useDraft<string>("design"));
    await waitFor(() => assert.ok(design.result.current.temporary));
    await act(async () => {
      await design.result.current.save("poster");
    });
    assert.equal(design.result.current.saving, false);
    design.unmount();
    const video = renderHook(() => useDraft<string>("video"));
    await waitFor(() => assert.ok(video.result.current.draft));
    assert.equal(video.result.current.draft?.value, undefined);
    await act(async () => {
      await video.result.current.save("film");
    });
    video.unmount();
    const restored = renderHook(() => useDraft<string>("design"));
    await waitFor(() => assert.equal(restored.result.current.draft?.value, "poster"));
    assert.equal(restored.result.current.temporary, true);
  } finally {
    if (original) Object.defineProperty(globalThis, "indexedDB", original);
    else Reflect.deleteProperty(globalThis, "indexedDB");
  }
});
