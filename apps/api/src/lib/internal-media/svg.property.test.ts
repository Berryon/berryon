import fc from "fast-check";
import { expect, it } from "vitest";
import { createInternalMediaRoute } from "../../routes/internal-media";
import type { UploadOptions } from "../r2";

const token = "x".repeat(40);
const request = {
  taskId: "task",
  attemptId: "attempt",
  sourceUrl: "https://fal.media/image.svg",
  mode: "vectorize",
};

function fixture(svg: string) {
  const objects = new Map<string, UploadOptions>();
  const route = createInternalMediaRoute({
    getServiceToken: () => token,
    deps: {
      fetchImpl: async () => new Response(svg, { headers: { "content-type": "image/svg+xml" } }),
      r2: {
        async head(key) {
          const o = objects.get(key);
          return o
            ? { size: o.data.length, metadata: o.metadata, contentType: o.contentType }
            : null;
        },
        async upload(o) {
          const created = !objects.has(o.key);
          if (created) objects.set(o.key, o);
          return { key: o.key, url: "", size: o.data.length, created };
        },
      },
    },
  });
  return {
    objects,
    send: (options: Partial<typeof request> = {}) =>
      route.request("/materialize-svg", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ ...request, deadlineAt: Date.now() + 60000, ...options }),
      }),
  };
}

it("preserves sanitized vector bytes for transparent and opaque artwork on replay", async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 4, max: 512 }), fc.boolean(), async (width, opaque) => {
      const { objects, send } = fixture(
        `<svg width="${width}" height="64" onload="bad()"><script>bad()</script><rect width="${opaque ? width : width / 2}" height="64"/></svg>`,
      );
      const first = await send();
      expect(first.status).toBe(200);
      expect(await (await send()).json()).toEqual(await first.json());
      expect(objects.size).toBe(1);
      const result = objects.get("generation-results/task/attempt/0");
      expect(result?.contentType).toBe("image/svg+xml");
      expect(result?.data.toString()).toContain("<rect");
      expect(result?.data.toString()).not.toContain("bad()");
    }),
    { numRuns: 10 },
  );
});

it("returns ordered editable layers including live text instead of a flattened preview", async () => {
  const { send, objects } = fixture(
    '<svg viewBox="0 0 640 480"><rect width="640" height="480"/><text x="25" y="90" font-size="32">Berryon</text></svg>',
  );
  const response = await send({ mode: "editable" });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    artifacts: [
      {
        r2Key: "generation-results/task/attempt/0",
        mimeType: "image/svg+xml",
        layerMetadata: { layerIndex: 0, editable: { kind: "svg" } },
      },
      {
        r2Key: "generation-results/task/attempt/1",
        mimeType: "image/png",
        layerMetadata: {
          layerIndex: 1,
          decompositionStrategy: "nb3-editable-svg",
          editable: { kind: "text", text: "Berryon" },
        },
      },
    ],
  });
  expect(objects.size).toBe(2);
});

it("rejects missing SVG, unsafe source and invalid mode before any write", async () => {
  const { objects, send } = fixture("PNG");
  for (const overrides of [
    {},
    { sourceUrl: "https://untrusted.example/art.svg" },
    { mode: "other" },
  ]) {
    expect((await send(overrides)).status).toBe(400);
  }
  expect(objects.size).toBe(0);
});
