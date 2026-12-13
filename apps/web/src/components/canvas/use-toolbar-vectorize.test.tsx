import assert from "node:assert/strict";
import test, { after } from "node:test";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import type { TLImageShape, TLVideoShape } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { ImageMeta } from "@/lib/image-assets";
import { useToolbarVectorize } from "./use-toolbar-vectorize";

const dom = installDomTestGlobals();
after(() => dom.restore());
const { renderHook } = await import("@testing-library/react");
function setup(source: ImageMeta["source"], type: "image" | "video" = "image") {
  const opened: string[] = [];
  const { result, unmount } = renderHook(() =>
    useToolbarVectorize({
      t: ((key: string) => key) as TFunction<"canvas">,
      getSelectedShape: () => ({ type, id: "shape:src" }) as TLImageShape | TLVideoShape,
      getSelectedImageMeta: () => ({ source }),
      onStartVectorize: (id) => opened.push(id),
    }),
  );
  result.current.handleVectorize();
  assert.equal(result.current.isVectorizing, false);
  unmount();
  return opened;
}
test("ready images open local vectorization without a session, purchase, or task", () => {
  assert.deepEqual(setup("uploaded"), ["shape:src"]);
  assert.deepEqual(setup("ai-generated"), ["shape:src"]);
  assert.deepEqual(setup("uploaded", "video"), []);
  assert.deepEqual(setup("draft"), []);
});
test("generation, decomposition and upload block handoff with the matching message", (t) => {
  const errors = t.mock.method(toast, "error", () => 0);
  for (const source of ["generating", "decomposing", "uploading"] as const)
    assert.deepEqual(setup(source), []);
  assert.deepEqual(
    errors.mock.calls.map((c) => c.arguments[0]),
    [
      "floatingToolbar.vectorizeUnavailableGenerating",
      "floatingToolbar.vectorizeUnavailableGenerating",
      "floatingToolbar.vectorizeUnavailableUploading",
    ],
  );
});
