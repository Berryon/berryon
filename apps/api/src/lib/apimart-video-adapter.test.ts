import { describe, expect, it } from "vitest";
import {
  ApimartVideoGenerationAdapter,
  buildApimartVideoEditBody,
  buildApimartVideoGenerationBody,
  canApimartExecuteVideoModel,
} from "./apimart-video-adapter";

describe("APIMart video adapter", () => {
  it("builds Seedance 2.0 Fast reference-to-video requests", () => {
    const body = buildApimartVideoGenerationBody(
      {
        prompt: "A city timelapse",
        model: "seedance-2.0-fast",
        duration: 8,
        aspectRatio: "21:9",
        resolution: "720p",
      },
      { referenceImageUrls: ["https://example.com/a.png", "https://example.com/b.png"] },
    );

    expect(body).toEqual({
      model: "doubao-seedance-2.0-fast",
      prompt: "A city timelapse",
      duration: 8,
      size: "21:9",
      resolution: "720p",
      generate_audio: true,
      image_urls: ["https://example.com/a.png", "https://example.com/b.png"],
    });
  });

  it("maps Seedance 2.0 auto aspect ratio to APIMart adaptive size", () => {
    const body = buildApimartVideoGenerationBody({
      prompt: "A product video with adaptive framing",
      model: "seedance-2.0",
      duration: 5,
      aspectRatio: "auto",
      resolution: "720p",
    });

    expect(body).toMatchObject({
      model: "doubao-seedance-2.0",
      size: "adaptive",
      resolution: "720p",
    });
  });

  it("builds Seedance start/end frame requests with explicit roles", () => {
    const body = buildApimartVideoGenerationBody(
      {
        prompt: "Transition from day to night",
        model: "seedance-2.0",
        duration: 5,
        aspectRatio: "16:9",
      },
      {
        startImageUrl: "https://example.com/start.png",
        endImageUrl: "https://example.com/end.png",
      },
    );

    expect(body.image_urls).toBeUndefined();
    expect(body.image_with_roles).toEqual([
      { url: "https://example.com/start.png", role: "first_frame" },
      { url: "https://example.com/end.png", role: "last_frame" },
    ]);
  });

  it("builds Kling Pro and Veo official requests", () => {
    expect(
      buildApimartVideoGenerationBody({
        prompt: "A concert stage",
        model: "kling-v3-pro",
        duration: 10,
        aspectRatio: "16:9",
      }),
    ).toMatchObject({ model: "kling-v3", mode: "pro", duration: 10, aspect_ratio: "16:9" });

    expect(
      buildApimartVideoGenerationBody(
        {
          prompt: "A smooth transition",
          model: "veo-3.1-generate-preview",
          duration: 8,
          aspectRatio: "16:9",
          resolution: "1080p",
        },
        {
          startImageUrl: "https://example.com/start.png",
          endImageUrl: "https://example.com/end.png",
        },
      ),
    ).toMatchObject({
      model: "veo3.1-quality-official",
      first_frame_image: "https://example.com/start.png",
      last_frame_image: "https://example.com/end.png",
    });
  });

  it("builds HappyHorse edit requests with APIMart resolution casing", () => {
    const body = buildApimartVideoEditBody(
      {
        projectId: "00000000-0000-4000-8000-000000000001",
        prompt: "Restyle this clip",
        videoUrl: "https://example.com/source.mp4",
        inputDuration: 8,
        inputWidth: 1920,
        inputHeight: 1080,
        model: "happy-horse",
        resolution: "720p",
      },
      {
        videoUrl: "https://example.com/source.mp4",
        referenceImageUrls: ["https://example.com/style.png"],
      },
    );

    expect(body).toEqual({
      model: "happyhorse-1.0",
      prompt: "Restyle this clip",
      video_url: "https://example.com/source.mp4",
      resolution: "720P",
      image_urls: ["https://example.com/style.png"],
    });
  });

  it("downloads completed video task results", async () => {
    const requests: Array<{ url: string; body?: string }> = [];
    const fetch = async (url: string, init?: { body?: string | FormData }) => {
      requests.push({ url, body: typeof init?.body === "string" ? init.body : undefined });
      if (url.endsWith("/v1/videos/generations")) {
        return new Response(JSON.stringify({ code: 200, data: [{ task_id: "task-video-1" }] }));
      }
      if (url.includes("/v1/tasks/task-video-1")) {
        return new Response(
          JSON.stringify({
            code: 200,
            data: {
              status: "completed",
              result: { videos: [{ url: ["https://cdn.example.com/out.mp4"] }] },
            },
          }),
        );
      }
      if (url === "https://cdn.example.com/out.mp4") {
        return new Response("video-bytes", { headers: { "content-type": "video/mp4" } });
      }
      return new Response("not found", { status: 404 });
    };
    const adapter = new ApimartVideoGenerationAdapter({
      apiKey: "test-key",
      fetch,
      pollIntervalMs: 1,
    });

    const result = await adapter.generateVideo({
      prompt: "A concert stage",
      model: "kling-v3-pro",
      duration: 5,
      aspectRatio: "16:9",
    });

    expect(result.videoData.toString()).toBe("video-bytes");
    expect(result.providerRequestId).toBe("task-video-1");
    expect(JSON.parse(requests[0].body || "{}")).toMatchObject({
      model: "kling-v3",
      mode: "pro",
    });
  });

  it("knows which video models APIMart can execute", () => {
    expect(canApimartExecuteVideoModel("seedance-2.0")).toBe(true);
    expect(canApimartExecuteVideoModel("happy-horse")).toBe(true);
    expect(canApimartExecuteVideoModel("unknown")).toBe(false);
  });
});
