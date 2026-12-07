import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processMaterializeRequest, processReviewPreview } from "./processor";

async function pngBytes(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 4, background: { r: 60, g: 120, b: 200, alpha: 1 } },
  })
    .png()
    .toBuffer();
}

describe("internal-media processor", () => {
  it("normalizes review previews to JPEG and rejects unallowlisted sources", async () => {
    const bytes = await pngBytes(1200, 800);
    const preview = await processReviewPreview(
      { sourceUrl: "https://cdn.berryon.ai/source.png", deadlineAt: Date.now() + 10_000 },
      {
        fetchImpl: async () =>
          new Response(new Uint8Array(bytes), {
            status: 200,
            headers: { "content-type": "image/png" },
          }),
      },
    );
    const meta = await sharp(preview).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(768);

    await expect(
      processReviewPreview({
        sourceUrl: "https://untrusted.example/source.png",
        deadlineAt: Date.now() + 10_000,
      }),
    ).rejects.toThrow(/not allowlisted/);
  });

  it("materializes images to R2 and reuses existing matching objects idempotently", async () => {
    const bytes = await pngBytes(64, 64);
    const store = new Map<
      string,
      { size: number; contentType?: string; metadata: Record<string, string> }
    >();
    const r2 = {
      async head(key: string) {
        return store.get(key) ?? null;
      },
      async upload(options: {
        key: string;
        data: Buffer;
        contentType: string;
        metadata?: Record<string, string>;
      }) {
        const existed = store.has(options.key);
        if (!existed) {
          store.set(options.key, {
            size: options.data.byteLength,
            contentType: options.contentType,
            metadata: options.metadata ?? {},
          });
        }
        return {
          key: options.key,
          url: `https://cdn.berryon.ai/${options.key}`,
          size: options.data.byteLength,
          created: !existed,
        };
      },
    };
    const deps = {
      r2,
      fetchImpl: async () =>
        new Response(new Uint8Array(bytes), {
          status: 200,
          headers: { "content-type": "image/png" },
        }),
    };
    const req = {
      purpose: "result" as const,
      taskId: "task_proc",
      attemptId: "att_1",
      outputs: [
        { mediaType: "image" as const, index: 0, sourceUrl: "https://cdn.berryon.ai/x.png" },
      ],
    };

    const first = await processMaterializeRequest(req, deps);
    const second = await processMaterializeRequest(req, deps);
    expect(first.artifacts).toEqual(second.artifacts);
    expect(first.artifacts[0]?.r2Key).toBe("generation-results/task_proc/att_1/0");
  });
});
