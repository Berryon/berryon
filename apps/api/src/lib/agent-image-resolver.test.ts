import * as imageProcessing from "@repo/media-processor/image-processing";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveAgentImageDataUrl } from "./agent-image-resolver";
import { assertMediaResourceAccess } from "./media-resource-access";
import { readR2Bytes } from "./r2";

vi.mock("./media-resource-access", () => ({
  assertMediaResourceAccess: vi.fn(async () => undefined),
  mediaResourceKey: vi.fn((url: string) => new URL(url).pathname.slice(1)),
}));
vi.mock("./r2", () => ({ readR2Bytes: vi.fn() }));

const url = "https://media.berryon.art/generation-results/task/attempt/0";

describe("authorized Agent image resolution", () => {
  beforeEach(() => {
    vi.mocked(assertMediaResourceAccess).mockReset().mockResolvedValue();
    vi.mocked(readR2Bytes).mockReset();
  });
  afterEach(() => vi.restoreAllMocks());

  it("authorizes before the bounded R2 read and preserves verified PNG bytes", async () => {
    const png = await sharp({
      create: { width: 2, height: 3, channels: 4, background: "#aabbcc" },
    })
      .png()
      .toBuffer();
    vi.mocked(readR2Bytes).mockResolvedValue(png);

    expect(await resolveAgentImageDataUrl("user-1", url)).toBe(
      `data:image/png;base64,${png.toString("base64")}`,
    );
    expect(assertMediaResourceAccess).toHaveBeenCalledWith("user-1", [url]);
    expect(readR2Bytes).toHaveBeenCalledWith("generation-results/task/attempt/0", MAX_UPLOAD_SIZE);
    expect(vi.mocked(assertMediaResourceAccess).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(readR2Bytes).mock.invocationCallOrder[0]!,
    );
  });

  it("does not read an unauthorized resource", async () => {
    vi.mocked(assertMediaResourceAccess).mockRejectedValue(new Error("Forbidden"));
    await expect(resolveAgentImageDataUrl("stranger", url)).rejects.toThrow("Forbidden");
    expect(readR2Bytes).not.toHaveBeenCalled();
  });

  it("rejects undecodable image bytes", async () => {
    vi.mocked(readR2Bytes).mockResolvedValue(Buffer.from("not an image"));
    await expect(resolveAgentImageDataUrl("user-1", url)).rejects.toThrow();
  });

  it("propagates the bounded read failure", async () => {
    vi.mocked(readR2Bytes).mockRejectedValue(new Error("Uploaded image exceeds size limit"));
    await expect(resolveAgentImageDataUrl("user-1", url)).rejects.toThrow("exceeds size limit");
  });

  it("rejects oversized prepared bytes", async () => {
    vi.mocked(readR2Bytes).mockResolvedValue(Buffer.from("source"));
    vi.spyOn(imageProcessing, "prepareImage").mockResolvedValueOnce({
      data: Buffer.alloc(MAX_UPLOAD_SIZE + 1),
      info: { width: 1, height: 1, size: MAX_UPLOAD_SIZE + 1 },
      mimeType: "image/png",
    });
    await expect(resolveAgentImageDataUrl("user-1", url)).rejects.toThrow("exceeds size limit");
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
  });
});
