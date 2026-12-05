import { describe, expect, it } from "vitest";

import { createBridgeCapability } from "./capability.js";
import { CAPABILITY_HEADER } from "./contracts.js";
import { handleR2BridgeRequest } from "./r2-bridge.js";

const SECRET = "offline-r2-bridge-secret";
const RESULT_KEY = "generation-results/task-1/attempt-1/0";
const encoder = new TextEncoder();

type StoredObject = {
  key: string;
  bytes: Uint8Array;
  etag: string;
  contentType?: string;
  customMetadata: Record<string, string>;
};

async function readStream(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    chunks.push(next.value);
    size += next.value.byteLength;
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function asR2Object(object: StoredObject): R2Object {
  return {
    key: object.key,
    size: object.bytes.byteLength,
    etag: object.etag,
    httpMetadata: object.contentType ? { contentType: object.contentType } : undefined,
    customMetadata: { ...object.customMetadata },
  } as unknown as R2Object;
}

function asR2ObjectBody(object: StoredObject): R2ObjectBody {
  return {
    ...asR2Object(object),
    body: new Response(object.bytes.buffer as ArrayBuffer).body,
  } as unknown as R2ObjectBody;
}

class FakeR2Bucket {
  readonly objects = new Map<string, StoredObject>();
  putCalls = 0;

  seed(
    key: string,
    body: string,
    customMetadata: Record<string, string>,
    contentType: string,
  ): void {
    this.objects.set(key, {
      key,
      bytes: encoder.encode(body),
      etag: '"seed-etag"',
      contentType,
      customMetadata: { ...customMetadata },
    });
  }

  async put(
    key: string,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | null | Blob,
    options?: R2PutOptions,
  ): Promise<R2Object | null> {
    this.putCalls += 1;
    if (options?.onlyIf && "etagDoesNotMatch" in options.onlyIf && this.objects.has(key)) {
      return null;
    }
    const bytes =
      value instanceof ReadableStream
        ? await readStream(value as ReadableStream<Uint8Array>)
        : new Uint8Array(value as ArrayBuffer);
    const object: StoredObject = {
      key,
      bytes,
      etag: '"fake-etag-1"',
      contentType:
        options?.httpMetadata instanceof Headers
          ? (options.httpMetadata.get("content-type") ?? undefined)
          : options?.httpMetadata?.contentType,
      customMetadata: { ...(options?.customMetadata ?? {}) },
    };
    this.objects.set(key, object);
    return asR2Object(object);
  }

  async head(key: string): Promise<R2Object | null> {
    const object = this.objects.get(key);
    return object ? asR2Object(object) : null;
  }

  async get(key: string): Promise<R2ObjectBody | null> {
    const object = this.objects.get(key);
    return object ? asR2ObjectBody(object) : null;
  }
}

function createEnv(bucket: FakeR2Bucket): Parameters<typeof handleR2BridgeRequest>[1] {
  return {
    MEDIA_BUCKET: bucket as unknown as R2Bucket,
    R2_BRIDGE_SECRET: SECRET,
    MEDIA_MAX_OUTPUT_BYTES: "5",
  };
}

async function capabilityFor(): Promise<string> {
  return createBridgeCapability(SECRET, RESULT_KEY, Date.now() + 60_000);
}

function requestFor(
  options: { method?: string; token?: string; headers?: HeadersInit; body?: BodyInit | null } = {},
): Request {
  const headers = new Headers(options.headers);
  if (options.token) headers.set(CAPABILITY_HEADER, options.token);
  return new Request(`https://media.r2/${RESULT_KEY}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body,
  });
}

function videoHeaders(): Record<string, string> {
  return {
    "content-length": "5",
    "content-type": "video/mp4",
    "x-media-meta-duration": "6.5",
    "x-media-meta-height": "720",
    "x-media-meta-media-type": "video",
    "x-media-meta-width": "1280",
  };
}

describe("R2 bridge video metadata", () => {
  it("writes, reads, and conditionally replays a video without overwriting it", async () => {
    const bucket = new FakeR2Bucket();
    const env = createEnv(bucket);
    const token = await capabilityFor();

    const put = await handleR2BridgeRequest(
      requestFor({ method: "PUT", token, headers: videoHeaders(), body: "12345" }),
      env,
    );
    expect(put.status).toBe(204);

    const head = await handleR2BridgeRequest(requestFor({ method: "HEAD", token }), env);
    expect(head.status).toBe(200);
    expect(head.headers.get("content-type")).toBe("video/mp4");
    expect(head.headers.get("x-media-meta-media-type")).toBe("video");
    expect(head.headers.get("x-media-meta-width")).toBe("1280");
    expect(head.headers.get("x-media-meta-height")).toBe("720");
    expect(head.headers.get("x-media-meta-duration")).toBe("6.5");

    const replay = await handleR2BridgeRequest(
      requestFor({ method: "PUT", token, headers: videoHeaders(), body: "abcde" }),
      env,
    );
    expect(replay.status).toBe(204);
    expect(new TextDecoder().decode(bucket.objects.get(RESULT_KEY)?.bytes)).toBe("12345");

    const get = await handleR2BridgeRequest(requestFor({ method: "GET", token }), env);
    expect(get.status).toBe(200);
    expect(await get.text()).toBe("12345");
    expect(bucket.putCalls).toBe(2);
  });

  it.each(["image/png", "video/avi", "text/html"])(
    "rejects a video PUT with an uncontrolled content type: %s",
    async (contentType) => {
      const bucket = new FakeR2Bucket();
      const token = await capabilityFor();
      const response = await handleR2BridgeRequest(
        requestFor({
          method: "PUT",
          token,
          headers: { ...videoHeaders(), "content-type": contentType },
          body: "12345",
        }),
        createEnv(bucket),
      );

      expect(response.status).toBe(400);
      expect(bucket.putCalls).toBe(0);
    },
  );

  it("rejects invalid duration and invalid stored video metadata", async () => {
    const bucket = new FakeR2Bucket();
    const token = await capabilityFor();
    const invalidDuration = await handleR2BridgeRequest(
      requestFor({
        method: "PUT",
        token,
        headers: { ...videoHeaders(), "x-media-meta-duration": "-1" },
        body: "12345",
      }),
      createEnv(bucket),
    );
    expect(invalidDuration.status).toBe(400);

    bucket.seed(
      RESULT_KEY,
      "12345",
      {
        "materialization-version": "1",
        "media-type": "video",
        width: "1280",
        height: "720",
        duration: "-1",
      },
      "video/mp4",
    );
    const invalidStored = await handleR2BridgeRequest(
      requestFor({ method: "HEAD", token }),
      createEnv(bucket),
    );
    expect(invalidStored.status).toBe(422);
  });
});
