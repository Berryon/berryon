import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

const download = vi.hoisted(() => vi.fn());
const adapterDecomposeMock = vi.hoisted(() => vi.fn());

vi.mock("./media-byok-context", () => ({
  getActiveApimartCredentials: () => ({ apiKey: "test-key", baseUrl: "https://api.apimart.ai" }),
  getFalClient: vi.fn(),
}));

vi.mock("./apimart-image-adapter", () => ({
  ApimartImageGenerationAdapter: class {
    downloadImages = download;
    decomposeImage = adapterDecomposeMock;
  },
}));

import { decomposeImageViaNanoBanana3 } from "./decompose";

describe("decomposeImageViaNanoBanana3", () => {
  it("drops empty transparent subject layers and re-indexes surviving layers contiguously", async () => {
    const bg = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 4,
        background: { r: 20, g: 30, b: 40, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const emptySubject = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();

    const rawSubject = Buffer.alloc(100 * 100 * 4, 0);
    for (let y = 10; y < 50; y += 1) {
      for (let x = 20; x < 60; x += 1) {
        const idx = (y * 100 + x) * 4;
        rawSubject[idx] = 255;
        rawSubject[idx + 1] = 100;
        rawSubject[idx + 2] = 50;
        rawSubject[idx + 3] = 255;
      }
    }
    const visibleSubject = await sharp(rawSubject, {
      raw: { width: 100, height: 100, channels: 4 },
    })
      .png()
      .toBuffer();

    adapterDecomposeMock.mockResolvedValueOnce({
      providerRequestId: "req-nb3-1",
      images: [
        { imageData: bg, mimeType: "image/png" },
        { imageData: emptySubject, mimeType: "image/png" },
        { imageData: visibleSubject, mimeType: "image/png" },
        { imageData: emptySubject, mimeType: "image/png" },
      ],
    });

    const result = await decomposeImageViaNanoBanana3({
      imageUrl: "https://cdn.berryon.ai/src.png",
      mode: "quality",
    });

    expect(result.strategy).toBe("nano-banana-3");
    expect(result.layers).toHaveLength(2);
    expect(result.layers[0]).toMatchObject({
      type: "background",
      index: 0,
      bbox: { x: 0, y: 0, w: 1, h: 1 },
    });
    expect(result.layers[1]).toMatchObject({
      type: "subject",
      index: 1,
      bbox: { x: 0.2, y: 0.1, w: 0.4, h: 0.4 },
    });
  });
});

it("allows a recovered layer download to finish beyond five minutes", async () => {
  vi.useFakeTimers();
  try {
    download.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                providerRequestId: "saved",
                images: [{ imageData: Buffer.from("background"), mimeType: "image/png" }],
              }),
            310000,
          ),
        ),
    );
    const result = decomposeImageViaNanoBanana3(
      { imageUrl: "https://example.org/image" },
      { requestId: "saved", deadlineMs: Date.now() + 400000 },
    );
    const check = expect(result).resolves.toMatchObject({ providerRequestId: "saved" });
    await vi.advanceTimersByTimeAsync(310000);
    await check;
    expect(download).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});
