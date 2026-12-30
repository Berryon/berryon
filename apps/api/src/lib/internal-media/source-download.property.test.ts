import fc from "fast-check";
import { expect, it } from "vitest";
import { fetchSourceBytes } from "./processor";

const download = (chunks: Uint8Array[], announced: number | undefined, limit: number) =>
  fetchSourceBytes("https://media.example.com/clip.mp4", "video", {
    allowlist: ["media.example.com"],
    deadlineAt: Date.now() + 5000,
    downloadTimeoutMs: 5000,
    maxDownloadBytes: limit,
    fetchImpl: async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const chunk of chunks) controller.enqueue(chunk);
            controller.close();
          },
        }),
        {
          headers: {
            "content-type": "video/mp4",
            ...(announced === undefined ? {} : { "content-length": String(announced) }),
          },
        },
      ),
  });

const chunksArb = fc.array(fc.uint8Array({ minLength: 1, maxLength: 300 }), { maxLength: 12 });

it("returns the exact body for any chunking and any announced length", async () => {
  await fc.assert(
    fc.asyncProperty(
      chunksArb,
      fc.option(fc.nat(4000), { nil: undefined }),
      async (chunks, announced) => {
        const { bytes } = await download(chunks, announced, 4000);
        expect(bytes.equals(Buffer.concat(chunks))).toBe(true);
      },
    ),
  );
});

it("rejects a body over the limit even when the announced length is smaller", async () => {
  await fc.assert(
    fc.asyncProperty(chunksArb, fc.nat(3600), async (chunks, seed) => {
      const total = Buffer.concat(chunks).byteLength;
      fc.pre(total > 0);
      const limit = seed % total;
      await expect(download(chunks, Math.min(1, limit), limit)).rejects.toMatchObject({
        status: 413,
      });
    }),
  );
});
