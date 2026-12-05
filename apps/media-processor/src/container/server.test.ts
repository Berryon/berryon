import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import type { ContainerMaterializeRequest } from "../contracts.js";
import { createResultKey } from "../policy.js";
import { createMediaServer, materializeContainerRequest, previewLogo } from "./server.js";
import type { VideoProbe } from "./video-probe.js";

type FetchImplementation = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

type StoredArtifact = {
  fileSize: number;
  mediaType: "image" | "video";
  mimeType: string;
  width: number;
  height: number;
  duration?: number;
  bytes?: Uint8Array;
};

type BridgeFetchOptions = {
  existing?: StoredArtifact;
  sourceBytes?: Uint8Array;
  sourceReply?: (url: string) => Response;
};

type UploadedArtifact = {
  key: string;
  bytes: Uint8Array;
  headers: Headers;
};

const textSvg = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><text x="4" y="26" font-size="20">Berryon</text></svg>',
);

function responseForArtifact(artifact: StoredArtifact): Response {
  const headers = new Headers({
    "content-length": String(artifact.fileSize),
    "content-type": artifact.mimeType,
    "x-media-meta-height": String(artifact.height),
    "x-media-meta-materialization-version": "1",
    "x-media-meta-media-type": artifact.mediaType,
    "x-media-meta-width": String(artifact.width),
  });
  if (artifact.duration !== undefined) {
    headers.set("x-media-meta-duration", String(artifact.duration));
  }
  return new Response(null, { status: 200, headers });
}

function keyFromBridgeUrl(url: string): string {
  return decodeURIComponent(url.slice("http://media.r2/".length));
}

async function bodyBytes(body: BodyInit | null | undefined): Promise<Uint8Array> {
  if (body === null || body === undefined) return new Uint8Array();
  return new Uint8Array(await new Response(body).arrayBuffer());
}

function createBridgeFetch(options: BridgeFetchOptions = {}): {
  fetchImpl: FetchImplementation;
  calls: Array<{ method: string; url: string }>;
  uploads: UploadedArtifact[];
} {
  const stored = new Map<string, StoredArtifact>();
  if (options.existing) {
    stored.set("generation-results/task-1/attempt-1/0", options.existing);
  }
  const calls: Array<{ method: string; url: string }> = [];
  const uploads: UploadedArtifact[] = [];

  const fetchImpl: FetchImplementation = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    calls.push({ method, url });

    if (url.startsWith("http://media.r2/")) {
      const key = keyFromBridgeUrl(url);
      if (method === "HEAD") {
        const artifact = stored.get(key);
        return artifact ? responseForArtifact(artifact) : new Response(null, { status: 404 });
      }
      if (method === "PUT") {
        const headers = new Headers(init?.headers);
        const bytes = await bodyBytes(init?.body);
        const artifact: StoredArtifact = {
          fileSize: Number(headers.get("content-length")),
          mediaType: headers.get("x-media-meta-media-type") as "image" | "video",
          mimeType: headers.get("content-type") ?? "",
          width: Number(headers.get("x-media-meta-width")),
          height: Number(headers.get("x-media-meta-height")),
          ...(headers.has("x-media-meta-duration")
            ? { duration: Number(headers.get("x-media-meta-duration")) }
            : {}),
          bytes,
        };
        stored.set(key, artifact);
        uploads.push({ key, bytes, headers });
        return new Response(null, { status: 204 });
      }
    }

    if (options.sourceReply) return options.sourceReply(url);
    const sourceBytes = options.sourceBytes ?? textSvg;
    return new Response(Uint8Array.from(sourceBytes).buffer, {
      status: 200,
      headers: { "content-length": String(sourceBytes.byteLength) },
    });
  };

  return { fetchImpl, calls, uploads };
}

function imageOutput(
  index = 0,
): Extract<ContainerMaterializeRequest["outputs"][number], { mediaType: "image" }> {
  return {
    sourceUrl: `https://cdn.example.com/source-${index}.svg`,
    mediaType: "image",
    index,
    r2Key: createResultKey("task-1", "attempt-1", index),
    bridgeToken: "offline-capability",
  };
}

function videoOutput(index = 0): ContainerMaterializeRequest["outputs"][number] {
  return {
    sourceUrl: `https://cdn.example.com/source-${index}.mp4`,
    mediaType: "video",
    index,
    r2Key: createResultKey("task-1", "attempt-1", index),
    bridgeToken: "offline-capability",
  };
}

function createRequest(
  outputs: ContainerMaterializeRequest["outputs"] = [imageOutput()],
  overrides: Partial<
    Pick<ContainerMaterializeRequest, "downloadTimeoutMs" | "maxDownloadBytes" | "maxOutputBytes">
  > = {},
): ContainerMaterializeRequest {
  return {
    purpose: "result",
    taskId: "task-1",
    attemptId: "attempt-1",
    maxDownloadBytes: 100_000,
    downloadTimeoutMs: 1_000,
    probeTimeoutMs: 1_000,
    maxOutputBytes: 100_000,
    sourceHosts: ["cdn.example.com"],
    outputs,
    ...overrides,
  };
}

const fakeVideoProbe: VideoProbe = async (filePath) => {
  const bytes = await readFile(filePath);
  if (bytes.byteLength === 0) throw new Error("fake probe received an empty file");
  return { width: 1920, height: 1080, duration: 6.25 };
};

function videoResponse(bytes: Uint8Array, contentType?: string): Response {
  return new Response(Uint8Array.from(bytes).buffer, {
    status: 200,
    headers: {
      ...(contentType ? { "content-type": contentType } : {}),
      "content-length": String(bytes.byteLength),
    },
  });
}

describe("media processor container server", () => {
  it("answers GET /ready without accessing media sources or storage", async () => {
    const { calls, fetchImpl } = createBridgeFetch();
    await using server = createMediaServer(fetchImpl);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (address === null || typeof address === "string") throw new Error("Expected a TCP listener");

    const url = `http://127.0.0.1:${address.port}/ready`;
    const ready = await fetch(url);
    expect(ready.status).toBe(204);
    expect(await ready.text()).toBe("");

    const post = await fetch(url, { method: "POST" });
    expect(post.status).toBe(404);
    expect(await post.json()).toEqual({ error: "not_found" });
    expect(calls).toHaveLength(0);
  });

  it.each(["jpeg", "png", "webp"] as const)(
    "persists original %s bytes and replays the same artifact",
    async (format) => {
      const bytes = await sharp({ create: { width: 4, height: 3, channels: 3, background: "red" } })
        .toFormat(format)
        .toBuffer();
      const bridge = createBridgeFetch({ sourceBytes: bytes });
      const request = createRequest([{ ...imageOutput(), imageFormat: "preserve" }]);
      const first = await materializeContainerRequest(request, bridge.fetchImpl);
      expect(first.artifacts[0]).toMatchObject({
        mimeType: `image/${format}`,
        fileSize: bytes.length,
      });
      expect(bridge.uploads[0].bytes).toEqual(new Uint8Array(bytes));
      expect(await materializeContainerRequest(request, bridge.fetchImpl)).toEqual(first);
      expect(bridge.uploads).toHaveLength(1);
    },
  );

  it("materializes an SVG text source as PNG under its deterministic R2 key", async () => {
    const { fetchImpl } = createBridgeFetch({ sourceBytes: textSvg });

    const result = await materializeContainerRequest(createRequest(), fetchImpl);

    expect(result.artifacts).toHaveLength(1);
    expect(result.artifacts[0]).toMatchObject({
      r2Key: "generation-results/task-1/attempt-1/0",
      mediaType: "image",
      mimeType: "image/png",
      width: 120,
      height: 40,
    });
    expect(result.artifacts[0].fileSize).toBeGreaterThan(0);
  });

  it("materializes video as an original bounded passthrough", async () => {
    const videoBytes = Uint8Array.from([0, 1, 2, 3, 4, 5]);
    const { fetchImpl, uploads } = createBridgeFetch({
      sourceReply: () => videoResponse(videoBytes, "video/mp4; codecs=avc1"),
    });

    const result = await materializeContainerRequest(
      createRequest([videoOutput()]),
      fetchImpl,
      fakeVideoProbe,
    );

    expect(result.artifacts).toEqual([
      expect.objectContaining({
        r2Key: "generation-results/task-1/attempt-1/0",
        mediaType: "video",
        mimeType: "video/mp4",
        width: 1920,
        height: 1080,
        duration: 6.25,
        fileSize: videoBytes.byteLength,
      }),
    ]);
    expect(uploads).toHaveLength(1);
    expect(uploads[0].bytes).toEqual(videoBytes);
    expect(uploads[0].headers.get("x-media-meta-media-type")).toBe("video");
  });

  it("does not download or rewrite an already materialized object", async () => {
    const { fetchImpl, calls } = createBridgeFetch({
      existing: {
        fileSize: 321,
        mediaType: "image",
        mimeType: "image/png",
        width: 120,
        height: 40,
      },
    });

    const result = await materializeContainerRequest(createRequest(), fetchImpl);

    expect(result.artifacts[0]).toMatchObject({
      fileSize: 321,
      width: 120,
      height: 40,
      mimeType: "image/png",
    });
    expect(calls.every(({ method }) => method === "HEAD")).toBe(true);
  });

  it("replays a video without downloading or writing it again", async () => {
    const existing: StoredArtifact = {
      fileSize: 6,
      mediaType: "video",
      mimeType: "video/mp4",
      width: 1280,
      height: 720,
      duration: 6.5,
    };
    const { fetchImpl, calls } = createBridgeFetch({
      existing,
      sourceReply: () => {
        throw new Error("video source should not be contacted on replay");
      },
    });

    const result = await materializeContainerRequest(
      createRequest([videoOutput()]),
      fetchImpl,
      fakeVideoProbe,
    );

    expect(result.artifacts[0]).toMatchObject(existing);
    expect(calls.every(({ method }) => method === "HEAD")).toBe(true);
  });

  it("is idempotent across a write followed by a replay", async () => {
    const { fetchImpl, calls } = createBridgeFetch({ sourceBytes: textSvg });
    const request = createRequest();

    const first = await materializeContainerRequest(request, fetchImpl);
    const second = await materializeContainerRequest(request, fetchImpl);

    expect(second).toEqual(first);
    expect(calls.filter(({ method }) => method === "PUT")).toHaveLength(1);
    expect(calls.filter(({ url }) => url === request.outputs[0].sourceUrl)).toHaveLength(1);
  });

  it("materializes mixed image and video outputs in index order", async () => {
    const videoBytes = Uint8Array.from([9, 8, 7, 6]);
    const { fetchImpl, uploads } = createBridgeFetch({
      sourceReply: (url) =>
        url.endsWith(".mp4") ? videoResponse(videoBytes, "video/webm") : videoResponse(textSvg),
    });

    const result = await materializeContainerRequest(
      createRequest([imageOutput(0), videoOutput(1)]),
      fetchImpl,
      fakeVideoProbe,
    );

    expect(result.artifacts.map((artifact) => artifact.mediaType)).toEqual(["image", "video"]);
    expect(result.artifacts[1]).toMatchObject({
      r2Key: "generation-results/task-1/attempt-1/1",
      mimeType: "video/webm",
      width: 1920,
      height: 1080,
    });
    expect(uploads).toHaveLength(2);
    expect(uploads[1].bytes).toEqual(videoBytes);
  });

  it("rejects an output key that is not derived from task, attempt, and index", async () => {
    const { fetchImpl, calls } = createBridgeFetch();
    const request = createRequest();
    request.outputs[0].r2Key = "generation-results/other-attempt/0";

    await expect(materializeContainerRequest(request, fetchImpl)).rejects.toThrow(
      "output key is not deterministic",
    );
    expect(calls).toHaveLength(0);
  });

  it.each(["image/png", "text/html", "application/octet-stream", undefined])(
    "rejects a video whose provider Content-Type is %s",
    async (contentType) => {
      const videoBytes = Uint8Array.from([0, 1, 2]);
      const { fetchImpl, uploads } = createBridgeFetch({
        sourceReply: () => videoResponse(videoBytes, contentType),
      });

      await expect(
        materializeContainerRequest(createRequest([videoOutput()]), fetchImpl, fakeVideoProbe),
      ).rejects.toThrow("unsupported video content type");
      expect(uploads).toHaveLength(0);
    },
  );

  it("rejects a video whose declared download size exceeds the limit", async () => {
    const videoBytes = Uint8Array.from([0, 1, 2, 3]);
    const { fetchImpl } = createBridgeFetch({
      sourceReply: () =>
        new Response(Uint8Array.from(videoBytes).buffer, {
          status: 200,
          headers: { "content-length": "5", "content-type": "video/mp4" },
        }),
    });

    await expect(
      materializeContainerRequest(
        createRequest([videoOutput()], { maxDownloadBytes: videoBytes.byteLength }),
        fetchImpl,
        fakeVideoProbe,
      ),
    ).rejects.toThrow("source exceeds configured size limit");
  });

  it("rejects a video that exceeds the output limit after bounded download", async () => {
    const videoBytes = Uint8Array.from([0, 1, 2, 3]);
    const { fetchImpl } = createBridgeFetch({
      sourceReply: () => videoResponse(videoBytes, "video/mp4"),
    });

    await expect(
      materializeContainerRequest(
        createRequest([videoOutput()], { maxOutputBytes: videoBytes.byteLength - 1 }),
        fetchImpl,
        fakeVideoProbe,
      ),
    ).rejects.toThrow("passthrough video exceeds configured output limit");
  });

  it("rejects a redirect that leaves the configured source allowlist", async () => {
    const { fetchImpl, calls } = createBridgeFetch({
      sourceReply: () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://evil.example.com/source.svg" },
        }),
    });

    await expect(materializeContainerRequest(createRequest(), fetchImpl)).rejects.toThrow(
      "source host is not allowlisted",
    );
    expect(calls.filter(({ url }) => url.startsWith("https://cdn.example.com"))).toHaveLength(1);
  });

  it("allows a source exactly at the download limit and rejects one byte over it", async () => {
    const exact = createBridgeFetch({ sourceBytes: textSvg });
    await expect(
      materializeContainerRequest(
        createRequest([imageOutput()], { maxDownloadBytes: textSvg.byteLength }),
        exact.fetchImpl,
      ),
    ).resolves.toBeDefined();

    const over = createBridgeFetch({ sourceBytes: textSvg });
    await expect(
      materializeContainerRequest(
        createRequest([imageOutput()], { maxDownloadBytes: textSvg.byteLength - 1 }),
        over.fetchImpl,
      ),
    ).rejects.toThrow("source exceeds configured size limit");
  });

  it("rejects a normalized PNG that exceeds the output limit", async () => {
    const { fetchImpl } = createBridgeFetch({ sourceBytes: textSvg });

    await expect(
      materializeContainerRequest(createRequest([imageOutput()], { maxOutputBytes: 1 }), fetchImpl),
    ).rejects.toThrow("normalized image exceeds configured size limit");
  });

  it("keeps the download timeout active while the response body is still streaming", async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        timer = setTimeout(() => controller.enqueue(textSvg), 100);
      },
      cancel() {
        if (timer !== undefined) clearTimeout(timer);
      },
    });
    const fetchImpl: FetchImplementation = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      const method = init?.method ?? (input instanceof Request ? input.method : "GET");
      if (url.startsWith("http://media.r2/") && method === "HEAD") {
        return new Response(null, { status: 404 });
      }
      return new Response(body, {
        status: 200,
        headers: { "content-length": String(textSvg.byteLength) },
      });
    };

    await expect(
      materializeContainerRequest(
        createRequest([imageOutput()], { downloadTimeoutMs: 10 }),
        fetchImpl,
      ),
    ).rejects.toThrow("source download timed out");
  });
});

it("prepares a white-region mask once under a distinct deterministic key", async () => {
  const mask = await sharp(Buffer.from([255, 255, 255, 0, 0, 0]), {
    raw: { width: 2, height: 1, channels: 3 },
  })
    .png()
    .toBuffer();
  const bridge = createBridgeFetch({ sourceBytes: mask });
  const request = {
    ...createRequest(),
    purpose: "input",
    outputs: [
      {
        ...imageOutput(),
        r2Key: "generation-prepared/task-1/attempt-1/0",
        maskDimensions: { width: 2, height: 1 },
      },
    ],
  };
  await materializeContainerRequest(request, bridge.fetchImpl);
  await materializeContainerRequest(request, bridge.fetchImpl);
  expect(bridge.uploads).toHaveLength(1);
  const pixels = await sharp(bridge.uploads[0]!.bytes).raw().toBuffer();
  expect(pixels[3]).toBe(0);
  expect(pixels[7]).toBe(255);
});
it.each(["input", "result"] as const)(
  "keeps legacy %s requests without a format policy in PNG",
  async (purpose) => {
    const bytes = await sharp({ create: { width: 4, height: 3, channels: 3, background: "red" } })
      .webp()
      .toBuffer();
    const bridge = createBridgeFetch({ sourceBytes: bytes });
    const request = {
      ...createRequest(),
      purpose,
      outputs: [{ ...imageOutput(), r2Key: createResultKey("task-1", "attempt-1", 0, purpose) }],
    };
    expect(
      (await materializeContainerRequest(request, bridge.fetchImpl)).artifacts[0],
    ).toMatchObject({ mimeType: "image/png", width: 4, height: 3 });
  },
);

it.each(["preserve", "jpeg-or-png"] as const)(
  "honors explicit input format policy %s",
  async (imageFormat) => {
    const bytes = await sharp({ create: { width: 4, height: 3, channels: 3, background: "red" } })
      .webp()
      .toBuffer();
    const bridge = createBridgeFetch({ sourceBytes: bytes });
    const request = {
      ...createRequest(),
      purpose: "input",
      outputs: [{ ...imageOutput(), imageFormat, r2Key: "generation-prepared/task-1/attempt-1/0" }],
    };
    const result = await materializeContainerRequest(request, bridge.fetchImpl);
    expect(result.artifacts[0]).toMatchObject({
      mimeType: imageFormat === "preserve" ? "image/webp" : "image/jpeg",
    });
    if (imageFormat === "preserve") expect(bridge.uploads[0].bytes).toEqual(new Uint8Array(bytes));
  },
);

it("reviews the flattened pixels before PUT and rejects a changed render", async () => {
  const output = imageOutput();
  const exactLogo = {
    anchor: "center" as const,
    widthFraction: 0.5,
    marginFraction: 0,
    logoUrl: "https://cdn.example.com/mark",
  };
  const base = await sharp({ create: { width: 80, height: 80, channels: 3, background: "white" } })
    .png()
    .toBuffer();
  const mark = await sharp({ create: { width: 20, height: 20, channels: 3, background: "black" } })
    .png()
    .toBuffer();
  const bridge = createBridgeFetch({
    sourceReply: (url) =>
      new Response(Uint8Array.from(url === exactLogo.logoUrl ? mark : base).buffer),
  });
  const request = createRequest();
  const { sha256, jpeg } = await previewLogo(
    { ...request, deadlineAt: Date.now() + 10000, sourceUrl: output.sourceUrl, exactLogo },
    bridge.fetchImpl,
  );
  expect(bridge.uploads).toHaveLength(0);
  const { data } = await sharp(jpeg)
    .extract({ left: 40, top: 40, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(data[0]).toBeLessThan(10);
  const render = (digest: string) =>
    materializeContainerRequest(
      createRequest([{ ...output, imageFormat: "logo-png", exactLogo, reviewedSha256: digest }]),
      bridge.fetchImpl,
    );
  await expect(render("0".repeat(64))).rejects.toThrow("changed after moderation");
  expect(bridge.uploads).toHaveLength(0);
  await render(sha256);
  expect(createHash("sha256").update(bridge.uploads[0]!.bytes).digest("hex")).toBe(sha256);
});
