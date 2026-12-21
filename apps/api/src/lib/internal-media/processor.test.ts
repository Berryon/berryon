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

  it("supports nb3-inpaint-base, binary-white-on-black masks, and trimAlphaSubject with idempotent trimmedBbox", async () => {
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

    // Build a 100x100 transparent subject PNG with opaque square at (25..74, 25..74)
    const rawSubject = Buffer.alloc(100 * 100 * 4, 0);
    for (let y = 25; y < 75; y += 1) {
      for (let x = 25; x < 75; x += 1) {
        const idx = (y * 100 + x) * 4;
        rawSubject[idx] = 255;
        rawSubject[idx + 1] = 255;
        rawSubject[idx + 2] = 255;
        rawSubject[idx + 3] = 255;
      }
    }
    const subjectBytes = await sharp(rawSubject, {
      raw: { width: 100, height: 100, channels: 4 },
    })
      .png()
      .toBuffer();

    // Build a 200x200 mask with a white stripe
    const rawMask = Buffer.alloc(200 * 200 * 3, 0);
    for (let y = 50; y < 150; y += 1) {
      for (let x = 50; x < 150; x += 1) {
        const idx = (y * 200 + x) * 3;
        rawMask[idx] = 255;
        rawMask[idx + 1] = 255;
        rawMask[idx + 2] = 255;
      }
    }
    const maskBytes = await sharp(rawMask, { raw: { width: 200, height: 200, channels: 3 } })
      .png()
      .toBuffer();

    const tinyBase = await pngBytes(200, 200);

    const deps = {
      r2,
      fetchImpl: async (input: string | URL | Request) => {
        const url = String(input);
        const body = url.includes("mask")
          ? maskBytes
          : url.includes("subject")
            ? subjectBytes
            : tinyBase;
        return new Response(new Uint8Array(body), {
          status: 200,
          headers: { "content-type": "image/png" },
        });
      },
    };

    // 1. nb3-inpaint-base + binary mask input materialization
    const inputRes = await processMaterializeRequest(
      {
        purpose: "input",
        taskId: "task_nb3",
        attemptId: "att_1",
        outputs: [
          {
            mediaType: "image",
            index: 0,
            sourceUrl: "https://cdn.berryon.ai/base.png",
            imageFormat: "nb3-inpaint-base",
          },
          {
            mediaType: "image",
            index: 1,
            sourceUrl: "https://cdn.berryon.ai/mask.png",
            maskDimensions: { width: 500, height: 500 },
            maskConvention: "binary-white-on-black",
          },
        ],
      },
      deps,
    );
    expect(inputRes.artifacts[0]?.width).toBe(500);
    expect(inputRes.artifacts[0]?.height).toBe(500);
    expect(inputRes.artifacts[1]?.width).toBe(500);
    expect(inputRes.artifacts[1]?.height).toBe(500);

    // 2. trimAlphaSubject result materialization + idempotent retry preserves trimmedBbox
    const trimReq = {
      purpose: "result" as const,
      taskId: "task_nb3_decomp",
      attemptId: "att_1",
      outputs: [
        {
          mediaType: "image" as const,
          index: 1,
          sourceUrl: "https://cdn.berryon.ai/subject.png",
          trimAlphaSubject: true,
        },
      ],
    };
    const firstTrim = await processMaterializeRequest(trimReq, deps);
    const secondTrim = await processMaterializeRequest(trimReq, deps);
    expect(firstTrim.artifacts[0]).toMatchObject({
      width: 50,
      height: 50,
      trimmedBbox: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
      emptyAlpha: false,
    });
    expect(secondTrim.artifacts).toEqual(firstTrim.artifacts);

    // 3. Fully transparent subject persists and replays emptyAlpha=true via R2 custom metadata
    const emptySubjectBytes = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const emptyTrimReq = {
      purpose: "result" as const,
      taskId: "task_nb3_decomp_empty",
      attemptId: "att_1",
      outputs: [
        {
          mediaType: "image" as const,
          index: 1,
          sourceUrl: "https://cdn.berryon.ai/empty-subject.png",
          trimAlphaSubject: true,
        },
      ],
    };
    const emptyDeps = {
      r2,
      fetchImpl: async () =>
        new Response(new Uint8Array(emptySubjectBytes), {
          status: 200,
          headers: { "content-type": "image/png" },
        }),
    };
    const firstEmpty = await processMaterializeRequest(emptyTrimReq, emptyDeps);
    const secondEmpty = await processMaterializeRequest(emptyTrimReq, emptyDeps);
    expect(firstEmpty.artifacts[0]).toMatchObject({
      width: 1,
      height: 1,
      emptyAlpha: true,
    });
    expect(secondEmpty.artifacts).toEqual(firstEmpty.artifacts);
  });

  it("rejects conflicting imageOutputSchema flag combinations", async () => {
    await expect(
      processMaterializeRequest({
        purpose: "input",
        taskId: "task_conflict_1",
        attemptId: "att_1",
        outputs: [
          {
            mediaType: "image",
            index: 0,
            sourceUrl: "https://cdn.berryon.ai/mask.png",
            maskConvention: "binary-white-on-black",
          },
        ],
      }),
    ).rejects.toThrow(/maskConvention requires maskDimensions/i);

    await expect(
      processMaterializeRequest({
        purpose: "input",
        taskId: "task_conflict_2",
        attemptId: "att_1",
        outputs: [
          {
            mediaType: "image",
            index: 0,
            sourceUrl: "https://cdn.berryon.ai/base.png",
            imageFormat: "nb3-inpaint-base",
            trimAlphaSubject: true,
          },
        ],
      }),
    ).rejects.toThrow(/trimAlphaSubject cannot be combined/i);

    await expect(
      processMaterializeRequest({
        purpose: "result",
        taskId: "task_conflict_3",
        attemptId: "att_1",
        outputs: [
          {
            mediaType: "image",
            index: 0,
            sourceUrl: "https://cdn.berryon.ai/subject.png",
            imageFormat: "jpeg-or-png",
            trimAlphaSubject: true,
          },
        ],
      }),
    ).rejects.toThrow(/trimAlphaSubject cannot be combined/i);

    await expect(
      processMaterializeRequest({
        purpose: "input",
        taskId: "task_conflict_4",
        attemptId: "att_1",
        outputs: [
          {
            mediaType: "image",
            index: 0,
            sourceUrl: "https://cdn.berryon.ai/mask.png",
            imageFormat: "nb3-inpaint-base",
            maskDimensions: { width: 512, height: 512 },
          },
        ],
      }),
    ).rejects.toThrow(/cannot be combined with nb3-inpaint-base/i);
  });

  it("drains parallel workers and deletes newly created keys via per-key fallback on materialization failure", async () => {
    const imgBytes = await pngBytes(64, 64);
    const deleted: string[] = [];
    let worker0Settled = false;

    await expect(
      processMaterializeRequest(
        {
          purpose: "result",
          taskId: "task_rollback",
          attemptId: "att_rollback",
          outputs: [
            { mediaType: "image", index: 0, sourceUrl: "https://cdn.berryon.ai/out-0.png" },
            { mediaType: "image", index: 1, sourceUrl: "https://cdn.berryon.ai/out-1.png" },
          ],
        },
        {
          fetchImpl: async () =>
            new Response(new Uint8Array(imgBytes), {
              status: 200,
              headers: { "content-type": "image/png" },
            }),
          r2: {
            head: async () => null,
            upload: async (options) => {
              if (options.key.endsWith("/0")) {
                await new Promise((resolve) => setTimeout(resolve, 35));
                worker0Settled = true;
                return {
                  key: options.key,
                  url: `https://cdn.berryon.ai/${options.key}`,
                  size: options.data.byteLength,
                  created: true,
                };
              }
              throw new Error("second output upload failed");
            },
            deleteMany: async () => {
              throw new Error("batch delete unavailable");
            },
            delete: async (key) => {
              deleted.push(key);
            },
          },
        },
      ),
    ).rejects.toThrow("second output upload failed");

    expect(worker0Settled).toBe(true);
    expect(deleted.sort()).toEqual([
      "generation-results/task_rollback/att_rollback/0",
      "generation-results/task_rollback/att_rollback/1",
    ]);
  });

  it("rolls back uploaded keys when the final deadline check expires right after upload", async () => {
    const imgBytes = await pngBytes(64, 64);
    const deleted: string[] = [];

    await expect(
      processMaterializeRequest(
        {
          purpose: "result",
          taskId: "task_deadline_rollback",
          attemptId: "att_deadline",
          deadlineAt: Date.now() + 80,
          outputs: [
            { mediaType: "image", index: 0, sourceUrl: "https://cdn.berryon.ai/out-0.png" },
          ],
        },
        {
          fetchImpl: async () =>
            new Response(new Uint8Array(imgBytes), {
              status: 200,
              headers: { "content-type": "image/png" },
            }),
          r2: {
            head: async () => null,
            upload: async (options) => {
              await new Promise((resolve) => setTimeout(resolve, 110));
              return {
                key: options.key,
                url: `https://cdn.berryon.ai/${options.key}`,
                size: options.data.byteLength,
                created: true,
              };
            },
            deleteMany: async (keys) => {
              deleted.push(...keys);
            },
          },
        },
      ),
    ).rejects.toThrow(/timed out/i);

    expect(deleted).toEqual(["generation-results/task_deadline_rollback/att_deadline/0"]);
  });
});
