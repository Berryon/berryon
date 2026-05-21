import { describe, expect, it, vi } from "vitest";
import {
  ApimartImageGenerationAdapter,
  buildApimartImageGenerationBody,
} from "./apimart-image-adapter";

describe("APIMart image adapter", () => {
  it("maps Berryon image params to APIMart generation body", () => {
    const body = buildApimartImageGenerationBody({
      model: "nano-banana-2",
      prompt: "cinematic product photo",
      negativePrompt: "blurry",
      aspectRatio: "16:9",
      imageSize: "2K",
      numberOfImages: 2,
      referenceImages: ["abc123", "data:image/jpeg;base64,def456"],
    });

    expect(body).toEqual({
      model: "gemini-3.1-flash-image-preview",
      prompt: "cinematic product photo\n\nAvoid: blurry",
      size: "16:9",
      resolution: "2K",
      n: 2,
      image_urls: ["data:image/png;base64,abc123", "data:image/jpeg;base64,def456"],
    });
  });

  it("omits size for auto aspect ratio", () => {
    const body = buildApimartImageGenerationBody({
      model: "nano-banana-2",
      prompt: "extend from reference",
      aspectRatio: "auto",
      imageSize: "1K",
      numberOfImages: 1,
    });

    expect(body).toEqual({
      model: "gemini-3.1-flash-image-preview",
      prompt: "extend from reference",
      resolution: "1K",
      n: 1,
    });
  });

  it("submits, polls status, downloads completed image URLs, and records task id", async () => {
    const downloadedImage = Buffer.from("apimart-image-bytes");
    const fetchMock = vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
      if (url === "https://api.apimart.ai/v1/images/generations") {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(init?.body ?? "{}")).toMatchObject({
          model: "gemini-3.1-flash-image-preview",
          prompt: "a neon city",
          size: "16:9",
          resolution: "2K",
          n: 1,
        });
        return new Response(
          JSON.stringify({
            code: 200,
            data: [{ status: "submitted", task_id: "task_123" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (url === "https://api.apimart.ai/v1/tasks/task_123?language=zh") {
        const taskPollCount = fetchMock.mock.calls.filter(([calledUrl]) =>
          String(calledUrl).includes("/v1/tasks/task_123"),
        ).length;
        return new Response(
          JSON.stringify({
            code: 200,
            data:
              taskPollCount === 1
                ? { id: "task_123", status: "processing", progress: 50 }
                : {
                    id: "task_123",
                    status: "completed",
                    progress: 100,
                    result: {
                      images: [{ url: ["https://upload.apimart.ai/generated.png"] }],
                    },
                    actual_time: 7,
                  },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (url === "https://upload.apimart.ai/generated.png") {
        return new Response(downloadedImage, {
          status: 200,
          headers: { "content-type": "image/png" },
        });
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });

    const recordedTaskIds: string[] = [];
    const adapter = new ApimartImageGenerationAdapter({
      apiKey: "test-key",
      fetch: fetchMock,
      pollIntervalMs: 0,
    });

    const result = await adapter.generateImages({
      model: "nano-banana-2",
      prompt: "a neon city",
      aspectRatio: "16:9",
      imageSize: "2K",
      numberOfImages: 1,
      onProviderRequestId: (id) => recordedTaskIds.push(id),
    });

    expect(recordedTaskIds).toEqual(["task_123"]);
    expect(result.providerRequestId).toBe("task_123");
    expect(result.images).toHaveLength(1);
    expect(result.images[0]).toMatchObject({
      width: 2048,
      height: 1152,
      mimeType: "image/png",
    });
    expect(result.images[0].imageData).toEqual(downloadedImage);
  });
});
