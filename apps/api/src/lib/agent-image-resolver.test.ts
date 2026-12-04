import * as imageProcessing from "@repo/media-processor/image-processing";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAgentImageResolverCache, resolveAgentImageDataUrl } from "./agent-image-resolver";
import { assertMediaResourceAccess } from "./media-resource-access";
import { readR2Bytes } from "./r2";

const imageLog = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn() }));
vi.mock("./logger", () => ({ appLogger: { child: () => imageLog } }));
vi.mock("./media-resource-access", () => ({
  assertMediaResourceAccess: vi.fn(async () => undefined),
  mediaResourceKey: vi.fn((url: string) => new URL(url).pathname.slice(1)),
}));
vi.mock("./r2", () => ({ readR2Bytes: vi.fn() }));

const url = "https://media.berryon.ai/generation-results/task/attempt/0";

describe("authorized Agent image resolution", () => {
  beforeEach(() => {
    clearAgentImageResolverCache();
    vi.mocked(assertMediaResourceAccess).mockReset().mockResolvedValue();
    vi.mocked(readR2Bytes).mockReset();
    imageLog.info.mockClear();
    imageLog.warn.mockClear();
  });
  afterEach(() => vi.restoreAllMocks());

  it("authorizes before the bounded R2 read and preserves verified PNG bytes", async () => {
    const png = await sharp({
      create: { width: 2, height: 3, channels: 4, background: "#aabbcc" },
    })
      .png()
      .toBuffer();
    vi.mocked(readR2Bytes).mockResolvedValue(png);

    expect(await resolveAgentImageDataUrl("user-1", url, undefined, "request-1")).toBe(
      `data:image/png;base64,${png.toString("base64")}`,
    );
    expect(assertMediaResourceAccess).toHaveBeenCalledWith("user-1", [url]);
    expect(readR2Bytes).toHaveBeenCalledWith(
      "generation-results/task/attempt/0",
      50 * 1024 * 1024,
      undefined,
    );
    expect(vi.mocked(assertMediaResourceAccess).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(readR2Bytes).mock.invocationCallOrder[0]!,
    );
    expect(imageLog.info).toHaveBeenCalledWith(
      {
        requestId: "request-1",
        stage: "encode",
        reason: undefined,
        sourceBytes: png.length,
        preparedBytes: png.length,
        durationMs: expect.any(Number),
        stageDurationsMs: {
          authorize: expect.any(Number),
          read: expect.any(Number),
          prepare: expect.any(Number),
          encode: expect.any(Number),
        },
      },
      "Agent image resolved",
    );
    expect(JSON.stringify(imageLog.info.mock.calls)).not.toContain(url);
    expect(JSON.stringify(imageLog.info.mock.calls)).not.toContain(png.toString("base64"));
  });

  it("does not read an unauthorized resource", async () => {
    vi.mocked(assertMediaResourceAccess).mockRejectedValue(new Error("Forbidden"));
    await expect(resolveAgentImageDataUrl("stranger", url)).rejects.toThrow("Forbidden");
    expect(readR2Bytes).not.toHaveBeenCalled();
    expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({
      stage: "authorize",
      reason: "access",
    });
  });

  it("prepares generated images larger than the upload limit as bounded vision previews", async () => {
    const png = await sharp({
      create: { width: 3000, height: 2500, channels: 3, background: "#aabbcc" },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
    expect(png.length).toBeGreaterThan(MAX_UPLOAD_SIZE);
    vi.mocked(readR2Bytes).mockImplementation(async (_key, maxBytes) => {
      if (png.length > maxBytes) throw new Error("Uploaded image exceeds size limit");
      return png;
    });

    const dataUrl = await resolveAgentImageDataUrl("user-1", url);
    const preview = Buffer.from(dataUrl.split(",")[1]!, "base64");
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(await sharp(preview).metadata()).toMatchObject({ width: 2560, height: 2133 });
    expect(preview.length).toBeLessThan(png.length);
    expect(await sharp(png).metadata()).toMatchObject({ width: 3000, height: 2500 });
  });

  it("rejects undecodable image bytes", async () => {
    vi.mocked(readR2Bytes).mockResolvedValue(Buffer.from("not an image"));
    await expect(resolveAgentImageDataUrl("user-1", url)).rejects.toThrow();
    expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({ stage: "prepare", reason: "decode" });
  });

  it("propagates the bounded read failure", async () => {
    vi.mocked(readR2Bytes).mockRejectedValue(new Error("Uploaded image exceeds size limit"));
    await expect(resolveAgentImageDataUrl("user-1", url)).rejects.toThrow("exceeds size limit");
    expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({ stage: "read", reason: "size_bound" });
  });

  it("propagates read failures without logging resource identifiers or untrusted errors", async () => {
    vi.mocked(readR2Bytes).mockRejectedValue(new Error(`Secret provider response ${url}`));
    await expect(resolveAgentImageDataUrl("user-1", url, undefined, "request-2")).rejects.toThrow(
      "Secret provider response",
    );
    expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({
      requestId: "request-2",
      stage: "read",
      reason: "read",
    });
    const logged = JSON.stringify(imageLog.warn.mock.calls);
    expect(logged).not.toContain("Secret provider response");
    expect(logged).not.toContain(url);
    expect(logged).not.toContain("generation-results");
    expect(logged).not.toContain("user-1");
  });

  it.each([false, true])(
    "distinguishes an R2 deadline from caller cancellation (cancelled=%s)",
    async (cancelled) => {
      const controller = new AbortController();
      vi.mocked(readR2Bytes).mockImplementationOnce(async () => {
        if (cancelled) controller.abort();
        throw new DOMException("R2 read timed out", "TimeoutError");
      });
      await expect(
        resolveAgentImageDataUrl("user-1", url, controller.signal),
      ).rejects.toMatchObject({
        name: "TimeoutError",
      });
      expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({
        stage: "read",
        reason: cancelled ? "aborted" : "read_timeout",
      });
    },
  );

  it("rejects oversized prepared bytes", async () => {
    vi.mocked(readR2Bytes).mockResolvedValue(Buffer.from("source"));
    vi.spyOn(imageProcessing, "prepareImage").mockResolvedValueOnce({
      data: Buffer.alloc(32 * 1024 * 1024 + 1),
      info: { width: 1, height: 1, size: 32 * 1024 * 1024 + 1 },
      mimeType: "image/png",
    });
    await expect(resolveAgentImageDataUrl("user-1", url)).rejects.toThrow("exceeds size limit");
    expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({
      stage: "prepare",
      reason: "size_bound",
    });
  });

  it("stops before authorization when already cancelled", async () => {
    await expect(
      resolveAgentImageDataUrl("user-1", url, AbortSignal.abort()),
    ).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(assertMediaResourceAccess).not.toHaveBeenCalled();
    expect(readR2Bytes).not.toHaveBeenCalled();
    expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({ reason: "aborted" });
  });

  it("stops before reading when cancelled during authorization", async () => {
    const controller = new AbortController();
    vi.mocked(assertMediaResourceAccess).mockImplementationOnce(async () => controller.abort());
    await expect(resolveAgentImageDataUrl("user-1", url, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(readR2Bytes).not.toHaveBeenCalled();
  });

  it("stops if cancelled during the resource read", async () => {
    const controller = new AbortController();
    vi.mocked(readR2Bytes).mockImplementation(async () => {
      controller.abort();
      return Buffer.from("not decoded after cancellation");
    });
    await expect(resolveAgentImageDataUrl("user-1", url, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(readR2Bytes).toHaveBeenCalledWith(
      "generation-results/task/attempt/0",
      50 * 1024 * 1024,
      controller.signal,
    );
    expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({ stage: "read", reason: "aborted" });
  });

  it("stops before encoding when cancelled during preparation", async () => {
    const controller = new AbortController();
    vi.mocked(readR2Bytes).mockResolvedValue(Buffer.from("source"));
    vi.spyOn(imageProcessing, "prepareImage").mockImplementationOnce(async () => {
      controller.abort();
      return {
        data: Buffer.from("prepared"),
        info: { width: 1, height: 1, size: 8 },
        mimeType: "image/png",
      };
    });
    await expect(resolveAgentImageDataUrl("user-1", url, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(imageLog.warn.mock.calls[0]?.[0]).toMatchObject({ stage: "prepare", reason: "aborted" });
  });
});
