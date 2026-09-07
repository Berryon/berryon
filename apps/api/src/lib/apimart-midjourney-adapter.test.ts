import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import {
  ApimartMidjourneyAdapter,
  buildApimartMidjourneyBody,
  canApimartMidjourneyExecuteModel,
} from "./apimart-midjourney-adapter";
import type { ProviderFetchInit } from "./apimart-provider-http";

describe("APIMart Midjourney adapter", () => {
  it.each([
    ["midjourney-v8.2", "8.2"],
    ["midjourney-v8.1", "8.1"],
    ["midjourney-v7", "7"],
  ] as const)("maps %s to provider version %s", (model, version) => {
    expect(canApimartMidjourneyExecuteModel(model)).toBe(true);
    expect(
      buildApimartMidjourneyBody({
        model,
        prompt: "cinematic portrait",
        aspectRatio: "3:2",
        numberOfImages: 4,
      }),
    ).toEqual({ prompt: "cinematic portrait", size: "3:2", version, speed: "fast" });
  });

  it("includes image-to-image controls and supported flags without generic image fields", () => {
    const body = buildApimartMidjourneyBody({
      model: "midjourney-v8.2",
      prompt: "turn this into an editorial campaign",
      aspectRatio: "16:9",
      imageSize: "2K",
      numberOfImages: 4,
      referenceImages: [
        "https://img.berryon.art/reference.png",
        "https://cdn.example.com/reference.jpg",
      ],
      midjourneyOptions: { hd: true, raw: true, referenceStrength: 1.75 },
    });

    expect(body).toEqual({
      prompt: "turn this into an editorial campaign",
      size: "16:9",
      version: "8.2",
      speed: "fast",
      image_urls: [
        "https://img.berryon.art/reference.png",
        "https://cdn.example.com/reference.jpg",
      ],
      iw: 1.75,
      hd: true,
      raw: true,
    });
    expect(body).not.toHaveProperty("model");
    expect(body).not.toHaveProperty("n");
    expect(body).not.toHaveProperty("resolution");
  });

  it("omits disabled, unsupported, and reference-only options", () => {
    expect(
      buildApimartMidjourneyBody({
        model: "midjourney-v7",
        prompt: "fashion editorial",
        imageSize: "2K",
        midjourneyOptions: { hd: true, raw: false, referenceStrength: 2.5 },
      }),
    ).toEqual({ prompt: "fashion editorial", size: "1:1", version: "7", speed: "fast" });
  });

  it("sends negative prompts through the provider's structured field", () => {
    expect(
      buildApimartMidjourneyBody({
        model: "midjourney-v8.2",
        prompt: "studio portrait",
        negativePrompt: "blurry, distorted hands",
      }),
    ).toEqual({
      prompt: "studio portrait",
      negative_prompt: "blurry, distorted hands",
      size: "1:1",
      version: "8.2",
      speed: "fast",
    });
  });

  it("submits one Imagine task, flattens four URLs, and reads actual image dimensions", async () => {
    const imageBuffers = await Promise.all([
      sharp({ create: { width: 640, height: 480, channels: 3, background: "red" } })
        .png()
        .toBuffer(),
      sharp({ create: { width: 800, height: 600, channels: 3, background: "green" } })
        .png()
        .toBuffer(),
      sharp({ create: { width: 1024, height: 768, channels: 3, background: "blue" } })
        .png()
        .toBuffer(),
      sharp({ create: { width: 1200, height: 900, channels: 3, background: "white" } })
        .png()
        .toBuffer(),
    ]);
    const urls = imageBuffers.map((_, index) => `https://upload.apimart.ai/mj-${index}.png`);
    const fetchMock = vi.fn(async (url: string, init?: ProviderFetchInit) => {
      if (url === "https://api.apimart.ai/v1/midjourney/generations") {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(typeof init?.body === "string" ? init.body : "{}")).toEqual({
          prompt: "architectural concept",
          size: "4:3",
          version: "8.1",
          speed: "fast",
          raw: true,
        });
        return Response.json({ data: [{ task_id: "mj-task-1", status: "submitted" }] });
      }

      if (url === "https://api.apimart.ai/v1/tasks/mj-task-1?language=zh") {
        return Response.json({
          data: {
            id: "mj-task-1",
            status: "completed",
            result: { images: [{ url: urls.slice(0, 2) }, { url: urls[2] }, { url: [urls[3]] }] },
          },
        });
      }

      const imageIndex = urls.indexOf(url);
      if (imageIndex >= 0) {
        return new Response(imageBuffers[imageIndex], {
          status: 200,
          headers: { "content-type": "image/png" },
        });
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });
    const requestIds: string[] = [];
    const adapter = new ApimartMidjourneyAdapter({
      apiKey: "test-key",
      fetch: fetchMock,
      pollIntervalMs: 0,
    });

    const result = await adapter.generateImages({
      model: "midjourney-v8.1",
      prompt: "architectural concept",
      aspectRatio: "4:3",
      midjourneyOptions: { hd: false, raw: true, referenceStrength: 1 },
      onProviderRequestId: (id) => requestIds.push(id),
    });

    expect(requestIds).toEqual(["mj-task-1"]);
    expect(result.providerRequestId).toBe("mj-task-1");
    expect(result.images.map(({ width, height }) => ({ width, height }))).toEqual([
      { width: 640, height: 480 },
      { width: 800, height: 600 },
      { width: 1024, height: 768 },
      { width: 1200, height: 900 },
    ]);
  });

  it("rejects a completed task that does not contain exactly four images", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/v1/midjourney/generations")) {
        return Response.json({ data: [{ task_id: "mj-short" }] });
      }
      if (url.includes("/v1/tasks/mj-short")) {
        return Response.json({
          data: {
            id: "mj-short",
            status: "completed",
            result: { images: [{ url: ["https://upload.apimart.ai/only-one.png"] }] },
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    const adapter = new ApimartMidjourneyAdapter({
      apiKey: "test-key",
      fetch: fetchMock,
      pollIntervalMs: 0,
    });

    await expect(
      adapter.generateImages({ model: "midjourney-v8.2", prompt: "incomplete task" }),
    ).rejects.toThrow("expected 4 image URLs, received 1");
  });
});
