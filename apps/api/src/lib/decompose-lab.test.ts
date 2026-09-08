import { vi } from "vitest";

vi.mock("./r2", () => ({
  uploadToR2: vi.fn(async ({ key, data }) => ({
    key,
    url: `https://img.berryon.art/${key}`,
    size: data.length,
  })),
}));

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { IAIService } from "../services/types";
import { runDecomposeLabExperiment } from "./decompose-lab";

function colorToRgb(color: string): [number, number, number] {
  const hex = color.replace("#", "");
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

async function makePng(
  width: number,
  height: number,
  colorAt: (x: number, y: number) => string,
): Promise<Buffer> {
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = colorToRgb(colorAt(x, y));
      const offset = (y * width + x) * 3;
      pixels[offset] = r;
      pixels[offset + 1] = g;
      pixels[offset + 2] = b;
    }
  }

  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
}

function makePartialAiService(methods: Partial<IAIService>): IAIService {
  return methods as IAIService;
}

describe("runDecomposeLabExperiment", () => {
  it("routes the Qwen baseline through aiService.decomposeImage with numLayers", async () => {
    const imageUrl = "https://img.berryon.art/dev/decompose-lab/source.jpg";
    const background = await makePng(80, 60, () => "#eee8dd");
    const subject = await makePng(20, 30, () => "#b48a5c");
    const decomposeCalls: Array<{ imageUrl: string; numLayers?: number }> = [];
    const aiService = makePartialAiService({
      async decomposeImage(params) {
        decomposeCalls.push({ imageUrl: params.imageUrl, numLayers: params.numLayers });
        params.onProviderRequestId?.("fal-request-456");
        return {
          providerRequestId: "fal-request-456",
          totalDurationMs: 100,
          layers: [
            {
              type: "background",
              imageData: background,
              mimeType: "image/png",
              index: 0,
              bbox: { x: 0, y: 0, w: 1, h: 1 },
            },
            {
              type: "subject",
              imageData: subject,
              mimeType: "image/png",
              index: 1,
              bbox: { x: 0.3, y: 0.25, w: 0.25, h: 0.5 },
            },
          ],
        };
      },
    });

    const result = await runDecomposeLabExperiment({
      imageUrl,
      strategies: ["qwen-layered"],
      numLayers: 6,
      aiService,
    });

    expect(decomposeCalls).toEqual([{ imageUrl, numLayers: 6 }]);
    expect(result.numLayers).toBe(6);
    expect(result.processingMode).toBe("fast");
    expect(result.results[0]).toMatchObject({
      strategy: "qwen-layered",
      status: "succeeded",
      providerRequestId: "fal-request-456",
    });
  });

  it("forwards the explicit processing mode to Qwen", async () => {
    const calls: Array<{ mode?: string }> = [];
    const aiService = makePartialAiService({
      async decomposeImage(params) {
        calls.push({ mode: params.mode });
        return {
          totalDurationMs: 10,
          layers: [
            {
              type: "background",
              imageData: await makePng(8, 8, () => "#ffffff"),
              mimeType: "image/png",
              index: 0,
              bbox: { x: 0, y: 0, w: 1, h: 1 },
            },
          ],
        };
      },
    });

    await runDecomposeLabExperiment({
      imageUrl: "https://img.berryon.art/dev/decompose-lab/source.jpg",
      strategies: ["qwen-layered"],
      numLayers: 4,
      processingMode: "quality",
      aiService,
    });

    expect(calls).toEqual([{ mode: "quality" }]);
  });

  it("reports an unconfigured LayerD comparison without blocking Qwen", async () => {
    const aiService = makePartialAiService({
      async decomposeImage() {
        return {
          totalDurationMs: 10,
          layers: [
            {
              type: "background",
              imageData: await makePng(8, 8, () => "#ffffff"),
              mimeType: "image/png",
              index: 0,
              bbox: { x: 0, y: 0, w: 1, h: 1 },
            },
          ],
        };
      },
    });

    const result = await runDecomposeLabExperiment({
      imageUrl: "https://img.berryon.art/dev/decompose-lab/source.jpg",
      strategies: ["qwen-layered", "layerd"],
      numLayers: 4,
      aiService,
    });

    expect(result.results.find((item) => item.strategy === "qwen-layered")?.status).toBe(
      "succeeded",
    );
    expect(result.results.find((item) => item.strategy === "layerd")).toMatchObject({
      status: "failed",
      error: "LayerD service is not configured",
    });
  });

  it("does not contain direct OpenAI API wiring", () => {
    const source = readFileSync(resolve(import.meta.dirname, "decompose-lab.ts"), "utf8");

    expect(source).not.toContain("OPENAI_API_KEY");
    expect(source).not.toContain("api.openai.com");
    expect(source).not.toContain("/v1/images/edits");
    expect(source).not.toContain("gpt-image-2");
  });
});
