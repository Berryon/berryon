import sharp from "sharp";
import { FormData } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApimartImageGenerationAdapter,
  ApimartTimeoutError,
  buildApimartImageGenerationBody,
} from "./apimart-image-adapter";
import type { ProviderFetchInit } from "./apimart-provider-http";
import * as imageProcessing from "./image-processing";
import * as r2 from "./r2";

describe("APIMart public Kling image references", () => {
  const origin = "http://localhost:8080/media";
  const local = `${origin}/assets/product.png`;
  const staged = "https://uploads.example/product.png";
  const remote = "https://img.example/style.png";
  beforeEach(async () => {
    vi.stubEnv("S3_PUBLIC_URL", origin);
    vi.stubEnv("SELF_HOST_MODE", "true");
    const image = await sharp({
      create: { width: 320, height: 320, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    vi.spyOn(r2, "readR2Bytes").mockResolvedValue(image);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it.each(["kling-v4-image", "kling-v4-long-image"])(
    "stages only local inputs in reference order for %s",
    async (model) => {
      const adapter = new ApimartImageGenerationAdapter({
        apiKey: "test",
        baseUrl: "https://custom.example",
        fetch: async (url, init) => {
          expect(init?.headers?.Authorization).toBe("Bearer test");
          if (url === "https://custom.example/v1/uploads/images?retention_days=3") {
            if (!(init?.body instanceof FormData)) throw new Error("Expected multipart upload");
            expect(init.body.get("file")).toBeInstanceOf(File);
            return Response.json({ url: staged });
          }
          expect(url).toBe("https://custom.example/v1/images/generations");
          const body = JSON.parse(String(init?.body));
          if (model === "kling-v4-image") expect(body.image_urls).toEqual([remote, staged]);
          else
            expect(body.image_with_roles).toEqual([
              { role: "style", url: remote },
              { role: "subject", url: staged },
            ]);
          return Response.json({ error: { message: "stop after submit" } }, { status: 400 });
        },
      });
      await expect(
        adapter.generateImages({
          model,
          prompt: "A watch",
          imageSize: "2K",
          referenceImages: [remote, local],
          ...(model === "kling-v4-long-image" && {
            longImage: { skill: "webpage", webpageRoles: ["style", "subject"] },
          }),
        }),
      ).rejects.toThrow("stop after submit");
      expect(r2.readR2Bytes).toHaveBeenCalledOnce();
    },
  );

  it("never submits a generation if the upload returned a private URL", async () => {
    const fetch = vi.fn(async () => Response.json({ url: local }));
    const adapter = new ApimartImageGenerationAdapter({ apiKey: "test", fetch });
    await expect(
      adapter.generateImages({
        model: "kling-v4-image",
        prompt: "A watch",
        referenceImages: [local],
      }),
    ).rejects.toThrow(/public URL/);
    expect(fetch).toHaveBeenCalledOnce();
  });
});

describe("APIMart image adapter", () => {
  it.each([
    ["nano-banana-2.1", "gemini-nano-banana-2.1", "4K", "4K", "1:8", 14],
    ["seedream-4.5", "seedream-4.5", undefined, "2K", "21:9", 10],
    ["flux-3-image", "flux-3-image", "1K", "1k", "auto", 10],
  ] as const)(
    "preserves text and multi-reference requests for %s",
    (model, slug, imageSize, resolution, aspectRatio, count) => {
      const input = { model, imageSize, aspectRatio, prompt: "A cedar desk" };
      const expected = { model: slug, prompt: input.prompt, resolution, size: aspectRatio, n: 1 };
      expect(buildApimartImageGenerationBody(input)).toEqual(expected);
      const referenceImages = Array.from(
        { length: count },
        (_, index) => `https://img.berryon.ai/ref-${index}.png`,
      );
      const n = model === "seedream-4.5" ? 4 : 1;
      expect(
        buildApimartImageGenerationBody({ ...input, referenceImages, numberOfImages: n }),
      ).toEqual({
        ...expected,
        n,
        image_urls: referenceImages,
      });
    },
  );

  it("rejects an unsupported Seedream 4.5 text-only batch before submitting", async () => {
    const fetch = vi.fn();
    const adapter = new ApimartImageGenerationAdapter({ apiKey: "test", fetch });
    await expect(
      adapter.generateImages({
        model: "seedream-4.5",
        prompt: "A cedar desk",
        referenceImages: [],
        numberOfImages: 2,
      }),
    ).rejects.toThrow(/requires a reference image/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"] as const)(
    "maps %s without falling back to GPT Image 2",
    (model) => {
      expect(
        buildApimartImageGenerationBody({
          model,
          prompt: "Render sketch",
          aspectRatio: "1:1",
          imageSize: "1K",
          width: 1024,
          height: 1024,
          quality: "medium",
          referenceImages: ["https://img.berryon.ai/sketch.png"],
        }),
      ).toEqual({
        model,
        prompt: "Render sketch",
        size: "1024x1024",
        resolution: "1k",
        n: 1,
        quality: "medium",
        image_urls: ["https://img.berryon.ai/sketch.png"],
      });
    },
  );

  it.each(["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"] as const)(
    "maps %s custom dimensions to its APIMart model",
    (model) => {
      expect(
        buildApimartImageGenerationBody({
          model,
          prompt: "Render sketch",
          aspectRatio: "1:1",
          imageSize: "1K",
          width: 1536,
          height: 1024,
          quality: "high",
        }),
      ).toEqual({
        model,
        prompt: "Render sketch",
        size: "1536x1024",
        resolution: "1k",
        n: 1,
        quality: "high",
      });
    },
  );

  it("maps GPT Image 2.6 animated GIF output to APIMart frame options", () => {
    expect(
      buildApimartImageGenerationBody({
        model: "gpt-image-2.6-flare",
        prompt: "a looping paper boat",
        aspectRatio: "1:1",
        imageSize: "1K",
        width: 640,
        height: 640,
        quality: "low",
        outputFormat: "gif",
        frameCount: 16,
        frameDurationMs: 100,
      }),
    ).toEqual({
      model: "gpt-image-2.6-flare",
      prompt: "a looping paper boat",
      n: 1,
      quality: "low",
      size: "640x640",
      output_format: "gif",
      frame_count: 16,
      frame_duration_ms: 100,
    });
  });

  it("rejects GIF on still-only models, edits, and multi-animation requests", () => {
    const base = {
      aspectRatio: "1:1" as const,
      imageSize: "1K" as const,
      outputFormat: "gif" as const,
      frameCount: 16,
      height: 640,
      width: 640,
    };
    expect(() =>
      buildApimartImageGenerationBody({ ...base, model: "gpt-image-2.5-flare", prompt: "loop" }),
    ).toThrow(/does not support GIF/);
    expect(() =>
      buildApimartImageGenerationBody({
        ...base,
        model: "gpt-image-2.6-flare",
        prompt: "loop",
        referenceImages: ["https://img.berryon.ai/reference.png"],
      }),
    ).toThrow(/image edits/);
    expect(() =>
      buildApimartImageGenerationBody({
        ...base,
        model: "gpt-image-2.6-flare",
        prompt: "loop",
        numberOfImages: 2,
      }),
    ).toThrow(/one animation/);
  });

  it("maps Nano Banana 3 resolutions, extreme ratios, and native transparent background", () => {
    expect(
      buildApimartImageGenerationBody({
        model: "nano-banana-3",
        prompt: "A single red apple on a transparent background",
        aspectRatio: "8:1",
        imageSize: "8K",
        numberOfImages: 1,
        background: "transparent",
      }),
    ).toEqual({
      model: "gemini-nano-banana-3",
      prompt: "A single red apple on a transparent background",
      size: "8:1",
      resolution: "8K",
      n: 1,
      background: "transparent",
      output_format: "png",
    });

    expect(() =>
      buildApimartImageGenerationBody({
        model: "nano-banana-3",
        prompt: "Batch 8K is not allowed",
        aspectRatio: "1:1",
        imageSize: "8K",
        numberOfImages: 2,
      }),
    ).toThrow(/8K supports one image/);
  });

  it("maps Berryon image params to APIMart generation body", () => {
    const body = buildApimartImageGenerationBody({
      model: "nano-banana-2",
      prompt: "cinematic product photo",
      negativePrompt: "blurry",
      aspectRatio: "16:9",
      imageSize: "2K",
      numberOfImages: 2,
      referenceImages: [
        "https://img.berryon.ai/reference.png",
        "https://img.berryon.ai/reference2.jpg",
      ],
    });

    expect(body).toEqual({
      model: "gemini-3.1-flash-image-preview",
      prompt: "cinematic product photo\n\nAvoid: blurry",
      size: "16:9",
      resolution: "2K",
      n: 2,
      image_urls: ["https://img.berryon.ai/reference.png", "https://img.berryon.ai/reference2.jpg"],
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

  it("maps additional Berryon image models to APIMart model IDs", () => {
    expect(
      buildApimartImageGenerationBody({
        model: "nano-banana-pro",
        prompt: "poster",
        aspectRatio: "1:1",
        imageSize: "4K",
        numberOfImages: 1,
      }),
    ).toMatchObject({
      model: "gemini-3-pro-image-preview",
      resolution: "4K",
    });

    expect(
      buildApimartImageGenerationBody({
        model: "seedream-5-lite",
        prompt: "replace the marked object",
        aspectRatio: "21:9",
        imageSize: "2K",
        numberOfImages: 1,
        referenceImages: [
          "https://cdn.berryon.ai/original.png",
          "https://cdn.berryon.ai/annotated-guide.png",
        ],
      }),
    ).toEqual({
      model: "doubao-seedream-5-0-lite",
      prompt: "replace the marked object",
      size: "21:9",
      resolution: "2K",
      n: 1,
      image_urls: [
        "https://cdn.berryon.ai/original.png",
        "https://cdn.berryon.ai/annotated-guide.png",
      ],
    });

    expect(
      buildApimartImageGenerationBody({
        model: "seedream-5-pro",
        prompt: "replace the marked object",
        aspectRatio: "4:3",
        imageSize: "2K",
        numberOfImages: 1,
        referenceImages: [
          "https://cdn.berryon.ai/original.png",
          "https://cdn.berryon.ai/annotated-guide.png",
        ],
      }),
    ).toEqual({
      model: "doubao-seedream-5-0-pro",
      prompt: "replace the marked object",
      size: "4:3",
      resolution: "2K",
      n: 1,
      image_urls: [
        "https://cdn.berryon.ai/original.png",
        "https://cdn.berryon.ai/annotated-guide.png",
      ],
    });

    expect(
      buildApimartImageGenerationBody({
        model: "flux-2-pro",
        prompt: "poster",
        aspectRatio: "3:2",
        imageSize: "2K",
        numberOfImages: 1,
      }),
    ).toMatchObject({
      model: "flux-2-pro",
      size: "3:2",
      resolution: "2K",
    });

    expect(
      buildApimartImageGenerationBody({
        model: "flux-3-image-klein",
        prompt: "add a blue scarf",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        referenceImages: ["https://cdn.berryon.ai/fox.jpg"],
      }),
    ).toEqual({
      model: "flux-3-image-klein",
      prompt: "add a blue scarf",
      size: "1:1",
      resolution: "1k",
      n: 1,
      image_urls: ["https://cdn.berryon.ai/fox.jpg"],
    });

    expect(
      buildApimartImageGenerationBody({
        model: "flux-3-image-klein",
        prompt: "a red fox",
        aspectRatio: "auto",
        imageSize: "4K",
        numberOfImages: 1,
      }),
    ).toEqual({
      model: "flux-3-image-klein",
      prompt: "a red fox",
      resolution: "4k",
      n: 1,
    });
  });

  it("maps GPT image models with quality and custom dimensions", () => {
    expect(
      buildApimartImageGenerationBody({
        model: "gpt-image-1.5",
        prompt: "poster",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 2,
        quality: "high",
      }),
    ).toEqual({
      model: "gpt-image-1.5-official",
      prompt: "poster",
      size: "3:2",
      n: 2,
      quality: "high",
    });

    expect(
      buildApimartImageGenerationBody({
        model: "gpt-image-2",
        prompt: "poster",
        aspectRatio: "16:9",
        imageSize: "1K",
        numberOfImages: 1,
        quality: "medium",
        width: 1920,
        height: 1080,
      }),
    ).toEqual({
      model: "gpt-image-2-official",
      prompt: "poster",
      size: "1920x1080",
      resolution: "1k",
      n: 1,
      quality: "medium",
    });

    expect(
      buildApimartImageGenerationBody({
        model: "gpt-image-2",
        prompt: "poster",
        aspectRatio: "auto",
        imageSize: "1K",
        numberOfImages: 1,
        quality: "low",
        referenceImages: [
          "https://cdn.berryon.ai/original.png",
          "https://cdn.berryon.ai/annotated-guide.png",
        ],
      }),
    ).toMatchObject({
      model: "gpt-image-2-official",
      size: "auto",
      resolution: "1k",
      quality: "low",
      image_urls: [
        "https://cdn.berryon.ai/original.png",
        "https://cdn.berryon.ai/annotated-guide.png",
      ],
    });
  });

  it("uses decoded JPEG dimensions instead of the requested size and records task id", async () => {
    const downloadedImage = await sharp({
      create: { width: 2848, height: 1600, channels: 3, background: "red" },
    })
      .jpeg()
      .toBuffer();
    const fetchMock = vi.fn(async (url: string, init?: ProviderFetchInit) => {
      if (url === "https://api.apimart.ai/v1/images/generations") {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(typeof init?.body === "string" ? init.body : "{}")).toMatchObject({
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
      width: 2848,
      height: 1600,
      mimeType: "image/jpeg",
    });
    expect(result.images[0].imageData).toEqual(downloadedImage);
  });

  it("keeps the failed task's structured error so it can be classified by reason", async () => {
    const taskError = {
      code: "task_failed",
      type: "task_failed",
      reason: "content_policy_violation",
      message: "生成的图片可能涉及版权内容，请调整提示词或参考图后重试。",
      param: "",
    };
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "https://api.apimart.ai/v1/images/generations") {
        return Response.json({ code: 200, data: [{ status: "submitted", task_id: "task_bad" }] });
      }
      if (url === "https://api.apimart.ai/v1/tasks/task_bad?language=zh") {
        return Response.json({
          code: 200,
          data: { id: "task_bad", status: "failed", progress: 100, error: taskError },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    const adapter = new ApimartImageGenerationAdapter({
      apiKey: "test-key",
      fetch: fetchMock,
      pollIntervalMs: 0,
    });

    await expect(
      adapter.generateImages({
        model: "nano-banana-2",
        prompt: "a neon city",
        aspectRatio: "16:9",
        imageSize: "2K",
        numberOfImages: 1,
      }),
    ).rejects.toMatchObject({ name: "ApimartApiError", taskError });
  });

  it("submits Seedream 5 Lite text-only batches with native APIMart n", async () => {
    const sizes = [
      { width: 3, height: 2 },
      { width: 5, height: 4 },
      { width: 9, height: 6 },
    ];
    const downloadedImages = await Promise.all(
      sizes.map((size) =>
        sharp({
          create: { ...size, channels: 3, background: "red" },
        })
          .png()
          .toBuffer(),
      ),
    );
    const submittedBodies: unknown[] = [];
    const fetchMock = vi.fn(async (url: string, init?: ProviderFetchInit) => {
      if (url === "https://api.apimart.ai/v1/images/generations") {
        submittedBodies.push(JSON.parse(typeof init?.body === "string" ? init.body : "{}"));
        return new Response(
          JSON.stringify({
            code: 200,
            data: [{ status: "submitted", task_id: "seedream-task-1" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (url === "https://api.apimart.ai/v1/tasks/seedream-task-1?language=zh") {
        return new Response(
          JSON.stringify({
            code: 200,
            data: {
              id: "seedream-task-1",
              status: "completed",
              result: {
                images: [
                  { url: "https://upload.apimart.ai/seedream-task-1-1.png" },
                  { url: "https://upload.apimart.ai/seedream-task-1-2.png" },
                  { url: "https://upload.apimart.ai/seedream-task-1-3.png" },
                ],
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (url.startsWith("https://upload.apimart.ai/")) {
        const index = Number(url.match(/-(\d)\.png$/)?.[1]) - 1;
        return new Response(downloadedImages[index], {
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
      model: "seedream-5-lite",
      prompt: "studio product photo",
      aspectRatio: "1:1",
      imageSize: "2K",
      numberOfImages: 3,
      onProviderRequestId: (id) => recordedTaskIds.push(id),
    });

    expect(submittedBodies).toHaveLength(1);
    expect(submittedBodies[0]).toMatchObject({
      model: "doubao-seedream-5-0-lite",
      prompt: "studio product photo",
      resolution: "2K",
      size: "1:1",
      n: 3,
    });
    expect(recordedTaskIds).toEqual(["seedream-task-1"]);
    expect(result.providerRequestId).toBe("seedream-task-1");
    expect(result.images).toHaveLength(3);
    for (const [index, image] of result.images.entries()) {
      expect(image).toMatchObject({ ...sizes[index], mimeType: "image/png" });
      expect(image.imageData).toEqual(downloadedImages[index]);
    }
  });
});

it("submits a staged PNG mask and preserves WebP output, request identity and dimensions", async () => {
  const webp = await sharp({ create: { width: 3, height: 2, channels: 3, background: "red" } })
    .webp()
    .toBuffer();
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: "inpaint-1" }] })))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            status: "completed",
            result: { images: [{ url: "https://upload.apimart.ai/result.webp" }] },
          },
        }),
      ),
    )
    .mockResolvedValueOnce(
      new Response(new Uint8Array(webp), { headers: { "content-type": "image/webp" } }),
    );
  const onProviderRequestId = vi.fn();
  const adapter = new ApimartImageGenerationAdapter({ apiKey: "test", fetch: fetchMock });
  const result = await adapter.inpaintImage({
    prompt: "red hat",
    imageData: "https://img.berryon.ai/source.jpg",
    maskData: "https://img.berryon.ai/alpha.png",
    onProviderRequestId,
  });
  expect(result).toMatchObject({ width: 3, height: 2, mimeType: "image/webp", imageData: webp });
  expect(onProviderRequestId).toHaveBeenCalledWith("inpaint-1");
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    model: "gemini-nano-banana-3",
    prompt: "red hat",
    image_urls: ["https://img.berryon.ai/source.jpg"],
    mask_url: "https://img.berryon.ai/alpha.png",
  });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it.each(["invalid", "truncated"] as const)("rejects %s downloaded image bytes", async (kind) => {
  const jpeg = await sharp({
    create: { width: 64, height: 64, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer();
  const bytes =
    kind === "invalid" ? Buffer.from("not an image") : jpeg.subarray(0, jpeg.length - 20);
  if (kind === "truncated") {
    await expect(sharp(bytes).metadata()).resolves.toMatchObject({ format: "jpeg" });
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: "invalid-output" }] })))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            status: "completed",
            result: { images: [{ url: "https://upload.apimart.ai/result.jpg" }] },
          },
        }),
      ),
    )
    .mockResolvedValueOnce(
      new Response(new Uint8Array(bytes), { headers: { "content-type": "image/jpeg" } }),
    );
  const adapter = new ApimartImageGenerationAdapter({ apiKey: "test", fetch: fetchMock });
  await expect(
    adapter.generateImages({ model: "seedream-5-lite", prompt: "red", imageSize: "2K" }),
  ).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it("normalizes EXIF rotation and reports dimensions of the final uploaded bytes", async () => {
  const bytes = await sharp({
    create: { width: 6, height: 4, channels: 3, background: "red" },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: "rotated-output" }] })))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            status: "completed",
            result: { images: [{ url: "https://upload.apimart.ai/result.jpg" }] },
          },
        }),
      ),
    )
    .mockResolvedValueOnce(
      new Response(new Uint8Array(bytes), {
        headers: { "content-type": "application/octet-stream" },
      }),
    );
  const adapter = new ApimartImageGenerationAdapter({ apiKey: "test", fetch: fetchMock });
  const result = await adapter.generateImages({
    model: "seedream-5-lite",
    prompt: "red",
    imageSize: "2K",
  });
  expect(result.images[0]).toMatchObject({ width: 4, height: 6, mimeType: "image/jpeg" });
  const metadata = await sharp(result.images[0].imageData).metadata();
  expect(metadata).toMatchObject({ width: 4, height: 6, format: "jpeg" });
  expect(metadata.orientation).toBeUndefined();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it("rejects an image decoded after the overall deadline with ApimartTimeoutError", async () => {
  const bytes = await sharp({
    create: { width: 3, height: 2, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer();
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: "decode-deadline" }] })))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            status: "completed",
            result: { images: [{ url: "https://upload.apimart.ai/result.jpg" }] },
          },
        }),
      ),
    )
    .mockResolvedValueOnce(new Response(new Uint8Array(bytes)));
  const originalPrepareImage = imageProcessing.prepareImage;
  const now = vi.spyOn(Date, "now").mockReturnValue(10_000);
  const decode = vi.spyOn(imageProcessing, "prepareImage").mockImplementation(async (...args) => {
    const result = await originalPrepareImage(...args);
    now.mockReturnValue(11_001);
    return result;
  });
  try {
    const adapter = new ApimartImageGenerationAdapter({
      apiKey: "test",
      fetch: fetchMock,
      timeoutMs: 1_000,
    });
    await expect(
      adapter.generateImages({ model: "seedream-5-lite", prompt: "red" }),
    ).rejects.toBeInstanceOf(ApimartTimeoutError);
    expect(decode).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  } finally {
    decode.mockRestore();
    now.mockRestore();
  }
});

describe("Kling Image 4.0 Long Image APIMart body", () => {
  it("sends ecommerce product urls and omits still-image fields", () => {
    expect(
      buildApimartImageGenerationBody({
        model: "kling-v4-long-image",
        prompt: "Detail page for @Image1",
        imageSize: "2K",
        aspectRatio: "1:1",
        numberOfImages: 1,
        referenceImages: ["https://img.berryon.ai/product.png"],
        longImage: { skill: "ecommerce", length: "medium" },
      }),
    ).toEqual({
      model: "kling-v4-long-image",
      prompt: "Detail page for @Image1",
      skill: "ecommerce",
      resolution: "2K",
      length: "medium",
      image_urls: ["https://img.berryon.ai/product.png"],
    });
  });

  it("rejects webpage length before a provider request", () => {
    expect(() =>
      buildApimartImageGenerationBody({
        model: "kling-v4-long-image",
        prompt: "A webpage",
        imageSize: "1K",
        longImage: { skill: "webpage", length: "long" },
      }),
    ).toThrow(/length/);
  });
});

describe("Nano Banana 3 editableSvg adapter support", () => {
  it("sets task: svg and omits background on buildApimartImageGenerationBody", () => {
    expect(
      buildApimartImageGenerationBody({
        model: "nano-banana-3",
        prompt: "Botanical serum poster",
        aspectRatio: "3:4",
        imageSize: "1K",
        numberOfImages: 1,
        background: "auto",
        editableSvg: true,
      }),
    ).toEqual({
      model: "gemini-nano-banana-3",
      prompt: "Botanical serum poster",
      task: "svg",
      size: "3:4",
      resolution: "1K",
      n: 1,
    });
  });

  it("downloads raw SVG XML without rasterizing when APIMart returns [svgUrl, pngPreviewUrl]", async () => {
    const rawSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="50">Hi</text></svg>';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: "nb3-svg-1" }] })))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              status: "completed",
              result: {
                images: [
                  {
                    url: [
                      "https://cdn.apimart.ai/output/asset.svg",
                      "https://cdn.apimart.ai/output/preview.png",
                    ],
                  },
                ],
              },
            },
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(rawSvg, { headers: { "content-type": "image/svg+xml" } }),
      );

    const adapter = new ApimartImageGenerationAdapter({ apiKey: "test", fetch: fetchMock });
    const result = await adapter.generateSvgArtwork({
      model: "nano-banana-3",
      prompt: "Vector emblem",
      aspectRatio: "1:1",
      imageSize: "1K",
    });

    expect(result.providerRequestId).toBe("nb3-svg-1");
    expect(result.svgText).toBe(rawSvg);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "https://cdn.apimart.ai/output/asset.svg",
      expect.anything(),
    );
  });
});

it("maps muse-image-2 tiers and automatic ratios", () => {
  const base = { model: "muse-image-2", prompt: "studio photo", aspectRatio: "auto" };
  const images = Array.from({ length: 10 }, (_, n) => `https://example.com/${n}.png`);
  for (const [imageSize, resolution] of [
    ["1K", "1K"],
    ["2K", "2K"],
  ] as const) {
    for (const refs of [[], images]) {
      const params = { ...base, imageSize, referenceImages: refs };
      expect(buildApimartImageGenerationBody(params)).toEqual({
        model: "muse-image-2-ext",
        prompt: base.prompt,
        n: 1,
        resolution,
        ...(refs.length ? { image_urls: refs } : {}),
      });
      expect(buildApimartImageGenerationBody({ ...params, aspectRatio: "4:5" })).toMatchObject({
        aspect_ratio: "4:5",
      });
    }
  }
  for (const invalid of [
    { referenceImages: [...images, "https://example.com/extra.png"] },
    { numberOfImages: 2 },
    { imageSize: "3K" as const },
    { imageSize: "4K" as const },
    { quality: "high" as const },
    { background: "transparent" as const },
    { aspectRatio: "1:4" },
  ])
    expect(() => buildApimartImageGenerationBody({ ...base, ...invalid })).toThrow();
});

it.each([
  ["flux-3.1-image", "quality"],
  ["flux-3.1-image-fast", "fast"],
] as const)("maps %s tiers and automatic ratios", (model, mode) => {
  const base = { model, prompt: "studio photo", aspectRatio: "auto" };
  const images = Array.from({ length: 10 }, (_, n) => `https://example.com/${n}.png`);
  for (const [imageSize, resolution] of [
    ["1K", "1MP"],
    ["2K", "4MP"],
    ["4K", "16MP"],
  ] as const) {
    for (const refs of [[], images]) {
      const params = { ...base, imageSize, referenceImages: refs };
      expect(buildApimartImageGenerationBody(params)).toEqual({
        model: "flux-3.1-image",
        prompt: base.prompt,
        n: 1,
        resolution,
        mode,
        output_format: "jpeg",
        aspect_ratio: refs.length ? "match_first_image" : "auto",
        ...(refs.length ? { image_urls: refs } : {}),
      });
      expect(buildApimartImageGenerationBody({ ...params, aspectRatio: "4:5" })).toMatchObject({
        aspect_ratio: "4:5",
      });
    }
  }
  for (const invalid of [
    { referenceImages: [...images, "https://example.com/extra.png"] },
    { numberOfImages: 2 },
    { imageSize: "3K" as const },
  ])
    expect(() => buildApimartImageGenerationBody({ ...base, ...invalid })).toThrow();
});
