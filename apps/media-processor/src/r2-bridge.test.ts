import { describe, expect, it } from "vitest";

import { createBridgeCapability } from "./capability.js";
import { CAPABILITY_HEADER, LOCAL_READ_HEADER } from "./contracts.js";
import { localPlateRead } from "./local-plate.js";
import { handleR2BridgeRequest } from "./r2-bridge.js";

const SECRET = "offline-r2-bridge-secret";
const RESULT_KEY = "generation-results/task-1/attempt-1/0";
const OTHER_RESULT_KEY = "generation-results/task-2/attempt-1/0";
const encoder = new TextEncoder();

type StoredObject = {
  key: string;
  bytes: Uint8Array;
  etag: string;
  contentType?: string;
  customMetadata: Record<string, string>;
};

type PutCall = {
  key: string;
  contentType?: string;
  customMetadata?: Record<string, string>;
};

async function readStream(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      chunks.push(result.value);
      size += result.value.byteLength;
    }
  } finally {
    reader.releaseLock();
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
  readonly putCalls: PutCall[] = [];
  readonly headCalls: string[] = [];
  readonly getCalls: string[] = [];

  seed(
    key: string,
    body: string,
    customMetadata: Record<string, string> = {},
    contentType = "image/png",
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
    const contentType =
      options?.httpMetadata instanceof Headers
        ? (options.httpMetadata.get("content-type") ?? undefined)
        : options?.httpMetadata?.contentType;
    this.putCalls.push({
      key,
      contentType,
      customMetadata: options?.customMetadata ? { ...options.customMetadata } : undefined,
    });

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
      contentType,
      customMetadata: { ...(options?.customMetadata ?? {}) },
    };
    this.objects.set(key, object);
    return asR2Object(object);
  }

  async head(key: string): Promise<R2Object | null> {
    this.headCalls.push(key);
    const object = this.objects.get(key);
    return object ? asR2Object(object) : null;
  }

  async get(key: string, _options?: R2GetOptions): Promise<R2ObjectBody | null> {
    this.getCalls.push(key);
    const object = this.objects.get(key);
    return object ? asR2ObjectBody(object) : null;
  }
}

type BridgeEnvironment = Parameters<typeof handleR2BridgeRequest>[1];
type EnvironmentOverrides = Partial<Omit<BridgeEnvironment, "MEDIA_BUCKET">>;

function createEnv(bucket: FakeR2Bucket, overrides: EnvironmentOverrides = {}): BridgeEnvironment {
  return {
    MEDIA_BUCKET: bucket as unknown as R2Bucket,
    R2_BRIDGE_SECRET: SECRET,
    MEDIA_MAX_OUTPUT_BYTES: "5",
    ...overrides,
  };
}

type RequestOptions = {
  method?: string;
  token?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
};

function requestFor(pathOrKey: string, options: RequestOptions = {}): Request {
  const path = pathOrKey.startsWith("/") ? pathOrKey : `/${pathOrKey}`;
  const headers = new Headers(options.headers);
  if (options.token !== undefined) headers.set(CAPABILITY_HEADER, options.token);

  const init: RequestInit & { duplex?: "half" } = {
    method: options.method ?? "GET",
    headers,
    body: options.body,
  };
  if (options.body instanceof ReadableStream) init.duplex = "half";
  return new Request(`https://media.r2${path}`, init);
}

function validPutHeaders(): Record<string, string> {
  return {
    "content-type": "image/png",
    "x-media-meta-media-type": "image",
    "x-media-meta-width": "640",
    "x-media-meta-height": "480",
  };
}

const invalidMetadataCases: Array<{
  name: string;
  headers: Record<string, string>;
  expected: string;
}> = [
  {
    name: "missing width",
    headers: { "x-media-meta-height": "480" },
    expected: "width",
  },
  {
    name: "missing height",
    headers: { "x-media-meta-width": "640" },
    expected: "height",
  },
  {
    name: "zero width",
    headers: { "x-media-meta-width": "0", "x-media-meta-height": "480" },
    expected: "width",
  },
  {
    name: "leading-zero width",
    headers: { "x-media-meta-width": "0640", "x-media-meta-height": "480" },
    expected: "width",
  },
  {
    name: "non-integer height",
    headers: { "x-media-meta-width": "640", "x-media-meta-height": "48.0" },
    expected: "height",
  },
  {
    name: "oversized height",
    headers: { "x-media-meta-width": "640", "x-media-meta-height": "12345678" },
    expected: "height",
  },
];

function streamedChunks(...chunks: string[]): ReadableStream<Uint8Array> {
  let index = 0;
  return new ReadableStream({
    pull(controller) {
      const chunk = chunks[index];
      if (chunk === undefined) {
        controller.close();
        return;
      }
      index += 1;
      controller.enqueue(encoder.encode(chunk));
    },
  });
}

async function capabilityFor(key: string = RESULT_KEY): Promise<string> {
  return createBridgeCapability(SECRET, key, Date.now() + 60_000);
}

async function expectNoSecret(response: Response): Promise<void> {
  expect(await response.clone().text()).not.toContain(SECRET);
  for (const value of response.headers.values()) {
    expect(value).not.toContain(SECRET);
  }
}

describe("R2 bridge", () => {
  it("rejects missing and invalid capabilities before touching R2", async () => {
    const bucket = new FakeR2Bucket();
    const env = createEnv(bucket);

    const missing = await handleR2BridgeRequest(requestFor(RESULT_KEY), env);
    expect(missing.status).toBe(400);

    const invalid = await handleR2BridgeRequest(
      requestFor(RESULT_KEY, { token: "not-a-capability" }),
      env,
    );
    expect(invalid.status).toBe(403);
    expect(bucket.headCalls).toHaveLength(0);
    expect(bucket.getCalls).toHaveLength(0);
    expect(bucket.putCalls).toHaveLength(0);
  });

  it("returns not configured without probing R2 when the bridge secret is absent", async () => {
    const bucket = new FakeR2Bucket();
    const token = await capabilityFor();
    const response = await handleR2BridgeRequest(
      requestFor(RESULT_KEY, { token }),
      createEnv(bucket, { R2_BRIDGE_SECRET: undefined }),
    );

    expect(response.status).toBe(503);
    expect(bucket.headCalls).toHaveLength(0);
    expect(bucket.getCalls).toHaveLength(0);
    expect(bucket.putCalls).toHaveLength(0);
  });

  it.each([
    "/generation-results/task/attempt/%2e%2e/0",
    "/generation-results/task/attempt/0%2f..%2f0",
    "/generation-results/task/attempt/0%5c..%5c0",
    "/generation-results/task//0",
    "/generation-results/task/attempt/0?download=1",
    "/not-generation-results/task/attempt/0",
  ])("rejects traversal or illegal result key %s", async (path) => {
    const bucket = new FakeR2Bucket();
    const env = createEnv(bucket);
    const token = await capabilityFor();

    const response = await handleR2BridgeRequest(requestFor(path, { token }), env);

    expect(response.status).toBe(400);
    expect(bucket.headCalls).toHaveLength(0);
    expect(bucket.getCalls).toHaveLength(0);
    expect(bucket.putCalls).toHaveLength(0);
  });

  it.each(["POST", "PATCH", "DELETE"])(
    "allows only HEAD, GET, and PUT; rejects %s",
    async (method) => {
      const bucket = new FakeR2Bucket();
      const response = await handleR2BridgeRequest(
        requestFor(RESULT_KEY, { method }),
        createEnv(bucket),
      );

      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("HEAD, GET, PUT");
      expect(await response.text()).toBe("method not allowed");
      expect(bucket.headCalls).toHaveLength(0);
      expect(bucket.getCalls).toHaveLength(0);
      expect(bucket.putCalls).toHaveLength(0);
    },
  );

  it("rejects a PUT whose declared content length exceeds the configured limit", async () => {
    const bucket = new FakeR2Bucket();
    const token = await capabilityFor();
    const response = await handleR2BridgeRequest(
      requestFor(RESULT_KEY, {
        method: "PUT",
        token,
        headers: { ...validPutHeaders(), "content-length": "6" },
        body: "123456",
      }),
      createEnv(bucket),
    );

    expect(response.status).toBe(413);
    expect(await response.text()).toBe("upload exceeds limit");
    expect(bucket.putCalls).toHaveLength(0);
    expect(bucket.objects.has(RESULT_KEY)).toBe(false);
  });

  it("rejects a streamed PUT when the received bytes exceed the configured limit", async () => {
    const bucket = new FakeR2Bucket();
    const token = await capabilityFor();
    const request = requestFor(RESULT_KEY, {
      method: "PUT",
      token,
      headers: { ...validPutHeaders(), "content-length": "5" },
      body: streamedChunks("123", "456"),
    });

    const response = await handleR2BridgeRequest(request, createEnv(bucket));
    expect(response.status).toBe(413);
    expect(await response.text()).toBe("upload exceeds limit");
    expect(bucket.putCalls).toHaveLength(0);
    expect(bucket.objects.has(RESULT_KEY)).toBe(false);
  });

  it.each(invalidMetadataCases)("rejects PUT metadata: $name", async ({ headers, expected }) => {
    const bucket = new FakeR2Bucket();
    const token = await capabilityFor();
    const response = await handleR2BridgeRequest(
      requestFor(RESULT_KEY, {
        method: "PUT",
        token,
        headers: { "content-type": "image/png", "x-media-meta-media-type": "image", ...headers },
        body: "data",
      }),
      createEnv(bucket),
    );

    expect(response.status).toBe(400);
    expect(await response.text()).toBe(`missing valid media metadata: ${expected}`);
    expect(bucket.putCalls).toHaveLength(0);
    expect(bucket.objects.has(RESULT_KEY)).toBe(false);
  });

  it.each(["image/jpeg", "image/png", "image/webp"])(
    "successfully PUTs, HEADs, and GETs %s with validated metadata",
    async (mimeType) => {
      const bucket = new FakeR2Bucket();
      const env = createEnv(bucket);
      const token = await capabilityFor();

      const put = await handleR2BridgeRequest(
        requestFor(RESULT_KEY, {
          method: "PUT",
          token,
          headers: { ...validPutHeaders(), "content-type": mimeType },
          body: "hello",
        }),
        env,
      );
      expect(put.status).toBe(204);
      expect(bucket.putCalls).toHaveLength(1);
      expect(bucket.putCalls[0]).toMatchObject({
        key: RESULT_KEY,
        contentType: mimeType,
        customMetadata: {
          "materialization-version": "1",
          "media-type": "image",
          width: "640",
          height: "480",
        },
      });
      expect(new TextDecoder().decode(bucket.objects.get(RESULT_KEY)?.bytes)).toBe("hello");

      const head = await handleR2BridgeRequest(
        requestFor(RESULT_KEY, { method: "HEAD", token }),
        env,
      );
      expect(head.status).toBe(200);
      expect(await head.text()).toBe("");
      expect(head.headers.get("content-length")).toBe("5");
      expect(head.headers.get("content-type")).toBe(mimeType);
      expect(head.headers.get("etag")).toBe('"fake-etag-1"');
      expect(head.headers.get("x-media-meta-materialization-version")).toBe("1");
      expect(head.headers.get("x-media-meta-media-type")).toBe("image");
      expect(head.headers.get("x-media-meta-width")).toBe("640");
      expect(head.headers.get("x-media-meta-height")).toBe("480");
      expect(bucket.getCalls).toHaveLength(0);

      const get = await handleR2BridgeRequest(
        requestFor(RESULT_KEY, { method: "GET", token }),
        env,
      );
      expect(get.status).toBe(200);
      expect(await get.text()).toBe("hello");
      expect(get.headers.get("content-length")).toBe("5");
      expect(get.headers.get("content-type")).toBe(mimeType);
      expect(get.headers.get("x-media-meta-width")).toBe("640");
      expect(bucket.getCalls).toEqual([RESULT_KEY]);
    },
  );

  it("only permits a capability to access its bound result key", async () => {
    const bucket = new FakeR2Bucket();
    const token = await capabilityFor(RESULT_KEY);
    const response = await handleR2BridgeRequest(
      requestFor(OTHER_RESULT_KEY, { token }),
      createEnv(bucket),
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("invalid or expired capability");
    expect(bucket.headCalls).toHaveLength(0);
    expect(bucket.getCalls).toHaveLength(0);
  });

  it("does not leak the bridge secret in error or object responses", async () => {
    const bucket = new FakeR2Bucket();
    bucket.seed(RESULT_KEY, "payload", {
      "media-type": "image",
      width: "1",
      height: "1",
      "materialization-version": "1",
      private: SECRET,
    });
    const token = await capabilityFor();
    const env = createEnv(bucket);

    const responses = [
      await handleR2BridgeRequest(requestFor(RESULT_KEY), env),
      await handleR2BridgeRequest(requestFor(RESULT_KEY, { token: "invalid-capability" }), env),
      await handleR2BridgeRequest(requestFor(RESULT_KEY, { token }), env),
    ];

    for (const response of responses) {
      await expectNoSecret(response);
    }
    expect(responses[2].headers.get("x-media-meta-private")).toBeNull();
  });
});

it("accepts a dev plate token only for a GET of the signed object in the local session", async () => {
  const bucket = new FakeR2Bucket();
  const env = createEnv(bucket, { LOCAL_COMPOSITION_SESSION: "local-test" });
  const key = "generation-prepared/task-1/attempt-1-plate/3";
  const source = `https://cdn.berryon.ai/${key}`;
  const options = { LOCAL_COMPOSITION_SESSION: "local-test", R2_BRIDGE_SECRET: SECRET };
  const until = Date.now() + 240_000;
  const { localPlateRead: read } = await localPlateRead(
    options,
    source,
    until,
    "generation-prepared",
  );
  if (!read) throw new Error("missing local plate read");
  expect(Number(read.token.split(".")[1])).toBeLessThanOrEqual(Date.now() + 60_000);
  const headers = { [LOCAL_READ_HEADER]: read.token };
  expect((await handleR2BridgeRequest(requestFor(key, { headers }), env)).status).toBe(404);
  expect(bucket.getCalls).toEqual([key]);
  for (const request of [
    requestFor(OTHER_RESULT_KEY, { headers }),
    requestFor(key, { headers, method: "PUT" }),
    requestFor(key, { token: read.token, method: "PUT" }),
  ])
    expect((await handleR2BridgeRequest(request, env)).status).toBeGreaterThanOrEqual(400);
  expect(
    (await handleR2BridgeRequest(requestFor(key, { headers }), createEnv(bucket))).status,
  ).toBe(400);
  expect(bucket.getCalls).toEqual([key]);
  expect(bucket.putCalls).toEqual([]);
  for (const raw of [
    `${source}?x`,
    source.replace("-plate", "-logo"),
    source.replace("cdn.berryon.ai", "fal.media"),
  ])
    expect(await localPlateRead(options, raw, until, "generation-prepared")).toEqual({});
  expect(
    await localPlateRead(options, source, until, "generation-prepared", OTHER_RESULT_KEY),
  ).toEqual({});
});
