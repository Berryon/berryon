import { afterEach, expect, it, vi } from "vitest";
import { parseContainerMaterializeRequest } from "./contracts.js";
import { MediaProcessorService } from "./index.js";

afterEach(() => {
  vi.useRealTimers();
});

vi.mock("cloudflare:workers", () => ({
  WorkerEntrypoint: class {
    constructor(
      _ctx: ExecutionContext,
      protected env: Env,
    ) {}
  },
}));
vi.mock("@cloudflare/containers", () => ({ Container: class {}, ContainerProxy: class {} }));

it("keeps the task container ready and retries its name on the next tick after a restart", async () => {
  const fetch = vi.fn(async (_request: Request) => new Response(null, { status: 204 }));
  fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
  const getByName = vi.fn(() => ({ fetch }));
  const service = new MediaProcessorService(
    {} as ExecutionContext,
    {
      MEDIA_PROCESSOR: { getByName },
    } as unknown as Env,
  );

  await expect(service.scheduled()).rejects.toThrow("HTTP 503");
  await service.scheduled();
  expect(getByName.mock.calls).toEqual([["media-pool:v1:1"], ["media-pool:v1:1"]]);
  for (const [request] of fetch.mock.calls) {
    expect([request.method, request.url]).toEqual(["GET", "http://media.processor/ready"]);
  }
});

it("routes concurrent canary, input, and result materializations through the existing slot", async () => {
  const firstTaskId = "00000000-0000-4000-8000-000000000003";
  const secondTaskId = "00000000-0000-4000-8000-000000000007";
  const requests = [
    { taskId: "media-input-canary", attemptId: "probe", purpose: "input" },
    { taskId: firstTaskId, attemptId: "materialize", purpose: "input" },
    { taskId: firstTaskId, attemptId: "materialize", purpose: "result" },
    { taskId: secondTaskId, attemptId: "materialize", purpose: "result" },
  ];
  const inputs = requests.map((request) => ({
    ...request,
    outputs: [{ index: 0, mediaType: "image", sourceUrl: "https://cdn.example.com/reference.png" }],
  }));
  const expectedKeys = [
    "generation-prepared/media-input-canary/probe/0",
    `generation-prepared/${firstTaskId}/materialize/0`,
    `generation-results/${firstTaskId}/materialize/0`,
    `generation-results/${secondTaskId}/materialize/0`,
  ];
  const bucket = new Map<string, Pick<R2Object, "size" | "customMetadata" | "httpMetadata">>();
  const fetch = vi.fn(async (request: Request) => {
    const { outputs } = parseContainerMaterializeRequest(await request.json());
    const artifacts = outputs.map(({ r2Key }) => {
      bucket.set(r2Key, {
        size: 200,
        httpMetadata: { contentType: "image/png" },
        customMetadata: {
          "materialization-version": "1",
          "media-type": "image",
          width: "32",
          height: "32",
        },
      });
      return {
        r2Key,
        mediaType: "image",
        mimeType: "image/png",
        width: 32,
        height: 32,
        fileSize: 200,
      };
    });
    return Response.json({ artifacts });
  });
  // Model the incident: only the slot serving the canary has an available instance.
  const unavailable = async () => new Response("No container instance available", { status: 503 });
  const getByName = vi.fn((name: string) => ({
    fetch: name === "media-pool:v1:1" ? fetch : unavailable,
  }));
  const service = new MediaProcessorService(
    {} as ExecutionContext,
    {
      MEDIA_SOURCE_ALLOWLIST: "cdn.example.com",
      R2_BRIDGE_SECRET: "offline-worker-bridge-secret",
      MEDIA_BUCKET: { head: async (key: string) => bucket.get(key) ?? null },
      MEDIA_PROCESSOR: { getByName },
    } as unknown as Env,
  );

  const results = await Promise.all(inputs.map((input) => service.materialize(input)));
  expect(getByName.mock.calls).toEqual(inputs.map(() => ["media-pool:v1:1"]));
  expect(results.map((result) => result.artifacts[0]?.r2Key)).toEqual(expectedKeys);
  expect([...bucket.keys()].sort()).toEqual([...expectedKeys].sort());

  const repeated = await Promise.all(inputs.map((input) => service.materialize(input)));
  expect(repeated).toEqual(results);
  expect(fetch).toHaveBeenCalledTimes(inputs.length);
});

it("checks retained bytes on replay and requires the digest from the private review", async () => {
  const logo = {
    anchor: "center",
    widthFraction: 0.5,
    marginFraction: 0,
    logoUrl: "https://cdn.example.com/mark",
  };
  const sha256 = "f".repeat(64);
  const fetch = vi.fn(
    async () =>
      new Response(Uint8Array.of(1, 2, 3), {
        headers: {
          "content-type": "image/jpeg",
          "content-length": "3",
          "x-reviewed-sha256": sha256,
        },
      }),
  );
  const head = vi.fn(async () => ({
    size: 100,
    checksums: { sha256: new Uint8Array(32).fill(255).buffer },
    httpMetadata: { contentType: "image/png" },
    customMetadata: {
      "materialization-version": "1",
      "media-type": "image",
      width: "32",
      height: "32",
    },
  }));
  const service = new MediaProcessorService(
    {} as ExecutionContext,
    {
      MEDIA_SOURCE_ALLOWLIST: "cdn.example.com",
      MEDIA_BUCKET: { head },
      MEDIA_PROCESSOR: { getByName: () => ({ fetch }) },
    } as unknown as Env,
  );
  const sourceUrl = "https://cdn.example.com/art";
  const preview = await service.previewLogo({
    sourceUrl,
    exactLogo: logo,
    deadlineAt: Date.now() + 10000,
  });
  expect(preview.sha256).toBe(sha256);
  expect(new Uint8Array(preview.jpeg)).toEqual(Uint8Array.of(1, 2, 3));
  const render = (reviewedSha256: string) =>
    service.materialize({
      taskId: "task",
      attemptId: "attempt",
      outputs: [
        {
          index: 0,
          mediaType: "image",
          sourceUrl,
          imageFormat: "logo-png",
          exactLogo: logo,
          reviewedSha256,
        },
      ],
    });
  await expect(render(sha256)).resolves.toMatchObject({ status: "succeeded" });
  await expect(render("0".repeat(64))).rejects.toThrow("does not match");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("retries transient container 503 responses during rollout within the deadline budget", async () => {
  vi.useFakeTimers();
  const bucket = new Map<string, Pick<R2Object, "size" | "customMetadata" | "httpMetadata">>();
  let calls = 0;
  const fetch = vi.fn(async (request: Request) => {
    calls += 1;
    if (calls <= 2) {
      return new Response("No container instance available", { status: 503 });
    }
    const { outputs } = parseContainerMaterializeRequest(await request.json());
    const artifacts = outputs.map(({ r2Key }) => {
      bucket.set(r2Key, {
        size: 120,
        httpMetadata: { contentType: "image/png" },
        customMetadata: {
          "materialization-version": "1",
          "media-type": "image",
          width: "32",
          height: "32",
        },
      });
      return {
        r2Key,
        mediaType: "image",
        mimeType: "image/png",
        width: 32,
        height: 32,
        fileSize: 120,
      };
    });
    return Response.json({ artifacts });
  });
  const service = new MediaProcessorService(
    {} as ExecutionContext,
    {
      MEDIA_SOURCE_ALLOWLIST: "cdn.example.com",
      R2_BRIDGE_SECRET: "offline-worker-bridge-secret",
      MEDIA_BUCKET: { head: async (key: string) => bucket.get(key) ?? null },
      MEDIA_PROCESSOR: { getByName: () => ({ fetch }) },
    } as unknown as Env,
  );

  const pending = service.materialize({
    taskId: "00000000-0000-4000-8000-000000000011",
    attemptId: "retry-503",
    purpose: "input",
    outputs: [{ index: 0, mediaType: "image", sourceUrl: "https://cdn.example.com/a.png" }],
  });
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  await vi.advanceTimersByTimeAsync(2_000);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  await vi.advanceTimersByTimeAsync(4_000);
  const result = await pending;
  expect(result.status).toBe("succeeded");
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("does not retry non-503 container errors and respects tight deadlines on 503", async () => {
  vi.useFakeTimers();
  const fetch500 = vi.fn(async () => new Response("internal error", { status: 500 }));
  const service500 = new MediaProcessorService(
    {} as ExecutionContext,
    {
      MEDIA_SOURCE_ALLOWLIST: "cdn.example.com",
      R2_BRIDGE_SECRET: "offline-worker-bridge-secret",
      MEDIA_BUCKET: { head: async () => null },
      MEDIA_PROCESSOR: { getByName: () => ({ fetch: fetch500 }) },
    } as unknown as Env,
  );
  await expect(
    service500.materialize({
      taskId: "00000000-0000-4000-8000-000000000012",
      attemptId: "no-retry-500",
      purpose: "input",
      outputs: [{ index: 0, mediaType: "image", sourceUrl: "https://cdn.example.com/a.png" }],
    }),
  ).rejects.toThrow("media processor container failed (500): internal error");
  expect(fetch500).toHaveBeenCalledTimes(1);

  const fetch503 = vi.fn(
    async () => new Response("No container instance available", { status: 503 }),
  );
  const service503 = new MediaProcessorService(
    {} as ExecutionContext,
    {
      MEDIA_SOURCE_ALLOWLIST: "cdn.example.com",
      R2_BRIDGE_SECRET: "offline-worker-bridge-secret",
      MEDIA_BUCKET: { head: async () => null },
      MEDIA_PROCESSOR: { getByName: () => ({ fetch: fetch503 }) },
    } as unknown as Env,
  );
  await expect(
    service503.materialize({
      taskId: "00000000-0000-4000-8000-000000000013",
      attemptId: "tight-deadline",
      purpose: "input",
      deadlineAt: Date.now() + 2_500,
      outputs: [{ index: 0, mediaType: "image", sourceUrl: "https://cdn.example.com/a.png" }],
    }),
  ).rejects.toThrow("media processor container failed (503): No container instance available");
  expect(fetch503).toHaveBeenCalledTimes(1);
});

it("retries transient 503 responses in previewLogo", async () => {
  vi.useFakeTimers();
  const sha256 = "a".repeat(64);
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response("No container instance available", { status: 503 }))
    .mockResolvedValueOnce(
      new Response(Uint8Array.of(9, 8, 7), {
        headers: {
          "content-type": "image/jpeg",
          "content-length": "3",
          "x-reviewed-sha256": sha256,
        },
      }),
    );
  const service = new MediaProcessorService(
    {} as ExecutionContext,
    {
      MEDIA_SOURCE_ALLOWLIST: "cdn.example.com",
      MEDIA_PROCESSOR: { getByName: () => ({ fetch }) },
    } as unknown as Env,
  );

  const pending = service.previewLogo({
    sourceUrl: "https://cdn.example.com/art",
    exactLogo: {
      anchor: "center",
      widthFraction: 0.5,
      marginFraction: 0,
      logoUrl: "https://cdn.example.com/mark",
    },
    deadlineAt: Date.now() + 10_000,
  });
  await vi.advanceTimersByTimeAsync(2_000);
  const preview = await pending;
  expect(preview.sha256).toBe(sha256);
  expect(fetch).toHaveBeenCalledTimes(2);
});
