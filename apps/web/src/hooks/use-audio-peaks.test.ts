import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { useAudioPeaks } = await import("./use-audio-peaks");

const saved = { fetch: globalThis.fetch, context: globalThis.OfflineAudioContext };
after(() => {
  cleanup();
  Object.assign(globalThis, { fetch: saved.fetch, OfflineAudioContext: saved.context });
  dom.restore();
});

test("peaks arrive without changing identity for the same finished sounds", async () => {
  Object.assign(globalThis, {
    fetch: async () => new Response(new ArrayBuffer(1)),
    OfflineAudioContext: class {
      async decodeAudioData() {
        return { duration: 2, getChannelData: () => new Float32Array(16_000).fill(1) };
      }
    },
  });
  const { result, rerender } = renderHook(({ urls }) => useAudioPeaks(urls), {
    initialProps: { urls: ["hook-a", null, "hook-a"] as (string | null)[] },
  });
  assert.equal(result.current.size, 0);
  await waitFor(() => assert.equal(result.current.get("hook-a")?.seconds, 2));
  const known = result.current;
  rerender({ urls: ["hook-a"] });
  assert.equal(result.current, known);
});
