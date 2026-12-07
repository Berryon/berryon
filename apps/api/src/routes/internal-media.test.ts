import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import type { InternalMediaR2 } from "../lib/internal-media/processor";
import { createInternalMediaRoute } from "./internal-media";

const SERVICE_TOKEN = "a".repeat(48);

function createMemoryR2() {
  const store = new Map<
    string,
    {
      bytes: Buffer;
      contentType: string;
      metadata: Record<string, string>;
      sha256Hex?: string;
    }
  >();

  const r2: InternalMediaR2 = {
    async head(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        size: entry.bytes.byteLength,
        contentType: entry.contentType,
        metadata: entry.metadata,
        etag: `"${createHash("sha256").update(entry.bytes).digest("hex").slice(0, 16)}"`,
      };
    },
    async upload(options) {
      if (options.onlyIfAbsent && store.has(options.key)) {
        return {
          key: options.key,
          url: `https://cdn.berryon.ai/${options.key}`,
          size: options.data.byteLength,
          created: false,
        };
      }
      store.set(options.key, {
        bytes: Buffer.from(options.data),
        contentType: options.contentType,
        metadata: options.metadata ?? {},
        sha256Hex: options.sha256Hex,
      });
      return {
        key: options.key,
        url: `https://cdn.berryon.ai/${options.key}`,
        size: options.data.byteLength,
        created: true,
      };
    },
  };

  return { store, r2 };
}

async function pngBytes(width: number, height: number, alpha = 1): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 220, g: 80, b: 40, alpha },
    },
  })
    .png()
    .toBuffer();
}

describe("internal-media route", () => {
  it("fails closed when service token is missing and rejects invalid bearer tokens", async () => {
    const unconfigured = createInternalMediaRoute({ getServiceToken: () => undefined });
    const res503 = await unconfigured.request("/health", {
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
    });
    expect(res503.status).toBe(503);

    const configured = createInternalMediaRoute({ getServiceToken: () => SERVICE_TOKEN });
    const res401Missing = await configured.request("/health");
    expect(res401Missing.status).toBe(401);

    const res401Wrong = await configured.request("/health", {
      headers: { authorization: `Bearer ${"b".repeat(48)}` },
    });
    expect(res401Wrong.status).toBe(401);

    const res200 = await configured.request("/health", {
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
    });
    expect(res200.status).toBe(200);
    await expect(res200.json()).resolves.toMatchObject({ ok: true });
  });

  it("produces 768px JPEG moderation previews on /review-preview and rejects unallowlisted hosts", async () => {
    const source = await pngBytes(1200, 800);
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array(source), { status: 200 }));
    const app = createInternalMediaRoute({
      getServiceToken: () => SERVICE_TOKEN,
      deps: { fetchImpl, allowlist: ["cdn.berryon.ai"] },
    });

    const rejected = await app.request("/review-preview", {
      method: "POST",
      headers: {
        authorization: `Bearer ${SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sourceUrl: "https://evil.example.com/image.png",
        deadlineAt: Date.now() + 30_000,
      }),
    });
    expect(rejected.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();

    const ok = await app.request("/review-preview", {
      method: "POST",
      headers: {
        authorization: `Bearer ${SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sourceUrl: "https://cdn.berryon.ai/test/sample.png",
        deadlineAt: Date.now() + 30_000,
      }),
    });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("image/jpeg");
    const jpeg = Buffer.from(await ok.arrayBuffer());
    expect(Number(ok.headers.get("content-length"))).toBe(jpeg.byteLength);
    const meta = await sharp(jpeg).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.width).toBe(768);
    expect(meta.height).toBe(512);
  });

  it("materializes images (preserve, resize, mask, layerRender, exactLogo) and videos idempotently", async () => {
    const basePng = await pngBytes(64, 48);
    const logoPng = await pngBytes(16, 16, 0.5);
    const whiteMaskPng = await sharp({
      create: { width: 64, height: 48, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .png()
      .toBuffer();

    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("/base.png")) return new Response(new Uint8Array(basePng), { status: 200 });
      if (url.endsWith("/logo.png")) return new Response(new Uint8Array(logoPng), { status: 200 });
      if (url.endsWith("/mask.png"))
        return new Response(new Uint8Array(whiteMaskPng), { status: 200 });
      if (url.endsWith("/clip.mp4")) {
        return new Response(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), {
          status: 200,
          headers: { "content-type": "video/mp4" },
        });
      }
      return new Response("not found", { status: 404 });
    });
    const videoProbe = vi.fn(async () => ({ width: 1280, height: 720, duration: 5.5 }));
    const { store, r2 } = createMemoryR2();
    const app = createInternalMediaRoute({
      getServiceToken: () => SERVICE_TOKEN,
      deps: { fetchImpl, r2, videoProbe, allowlist: ["cdn.berryon.ai"] },
    });

    // 1. Input preparation with resize + mask conversion
    const inputRes = await app.request("/materialize", {
      method: "POST",
      headers: {
        authorization: `Bearer ${SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        purpose: "input",
        taskId: "task-1",
        attemptId: "attempt-1",
        deadlineAt: Date.now() + 60_000,
        outputs: [
          {
            index: 0,
            mediaType: "image",
            sourceUrl: "https://cdn.berryon.ai/base.png",
            imageFormat: "jpeg-or-png",
            resizeMaxDimension: 32,
          },
          {
            index: 1,
            mediaType: "image",
            sourceUrl: "https://cdn.berryon.ai/mask.png",
            imageFormat: "preserve",
            maskDimensions: { width: 64, height: 48 },
          },
        ],
      }),
    });
    expect(inputRes.status).toBe(200);
    const inputJson = (await inputRes.json()) as {
      status: string;
      artifacts: Array<{ r2Key: string; width: number; height: number; mimeType: string }>;
    };
    expect(inputJson.status).toBe("succeeded");
    expect(inputJson.artifacts).toHaveLength(2);
    expect(inputJson.artifacts[0]).toMatchObject({
      r2Key: "generation-prepared/task-1/attempt-1/0",
      width: 32,
      height: 24,
    });
    expect(inputJson.artifacts[1]).toMatchObject({
      r2Key: "generation-prepared/task-1/attempt-1/1",
      width: 64,
      height: 48,
      mimeType: "image/png",
    });

    // 2. Preview logo + materialize exactLogo with reviewedSha256
    const previewRes = await app.request("/preview-logo", {
      method: "POST",
      headers: {
        authorization: `Bearer ${SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sourceUrl: "https://cdn.berryon.ai/base.png",
        exactLogo: {
          logoUrl: "https://cdn.berryon.ai/logo.png",
          anchor: "bottom-right",
          widthFraction: 0.25,
          marginFraction: 0.05,
        },
        deadlineAt: Date.now() + 60_000,
      }),
    });
    expect(previewRes.status).toBe(200);
    const sha256 = previewRes.headers.get("x-reviewed-sha256");
    expect(sha256).toMatch(/^[a-f0-9]{64}$/);

    const logoMatRes = await app.request("/materialize", {
      method: "POST",
      headers: {
        authorization: `Bearer ${SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        purpose: "result",
        taskId: "task-logo",
        attemptId: "attempt-1",
        deadlineAt: Date.now() + 60_000,
        outputs: [
          {
            index: 0,
            mediaType: "image",
            sourceUrl: "https://cdn.berryon.ai/base.png",
            imageFormat: "logo-png",
            exactLogo: {
              logoUrl: "https://cdn.berryon.ai/logo.png",
              anchor: "bottom-right",
              widthFraction: 0.25,
              marginFraction: 0.05,
            },
            reviewedSha256: sha256,
          },
        ],
      }),
    });
    expect(logoMatRes.status).toBe(200);
    expect(store.get("generation-results/task-logo/attempt-1/0")?.sha256Hex).toBe(sha256);

    // 3. Video + vector layer render + replay idempotency
    const mixedRes = await app.request("/materialize", {
      method: "POST",
      headers: {
        authorization: `Bearer ${SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        purpose: "result",
        taskId: "task-mixed",
        attemptId: "attempt-1",
        deadlineAt: Date.now() + 60_000,
        outputs: [
          {
            index: 0,
            mediaType: "video",
            sourceUrl: "https://cdn.berryon.ai/clip.mp4",
          },
          {
            index: 1,
            mediaType: "image",
            imageFormat: "preserve",
            layerRender: {
              width: 100,
              height: 50,
              content: {
                kind: "vector",
                color: "#112233",
                borderWidth: 2,
                borderColor: "#ffffff",
                borderRadius: 4,
              },
            },
          },
        ],
      }),
    });
    expect(mixedRes.status).toBe(200);
    const mixedJson = (await mixedRes.json()) as {
      artifacts: Array<{
        r2Key: string;
        mediaType: string;
        width: number;
        height: number;
        duration?: number;
      }>;
    };
    expect(mixedJson.artifacts[0]).toMatchObject({
      r2Key: "generation-results/task-mixed/attempt-1/0",
      mediaType: "video",
      width: 1280,
      height: 720,
      duration: 5.5,
    });
    expect(mixedJson.artifacts[1]).toMatchObject({
      r2Key: "generation-results/task-mixed/attempt-1/1",
      mediaType: "image",
      width: 100,
      height: 50,
    });

    // Replay returns existing objects without re-fetching source URLs.
    const callsBeforeReplay = fetchImpl.mock.calls.length;
    const replayRes = await app.request("/materialize", {
      method: "POST",
      headers: {
        authorization: `Bearer ${SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        purpose: "result",
        taskId: "task-mixed",
        attemptId: "attempt-1",
        deadlineAt: Date.now() + 60_000,
        outputs: [
          {
            index: 0,
            mediaType: "video",
            sourceUrl: "https://cdn.berryon.ai/clip.mp4",
          },
        ],
      }),
    });
    expect(replayRes.status).toBe(200);
    expect(fetchImpl.mock.calls.length).toBe(callsBeforeReplay);
  });
});
