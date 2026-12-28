import { PassThrough, Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateDownloadUrl,
  generateUploadUrl,
  readR2Bytes,
  resetR2Clients,
  streamReviewMedia,
  uploadToR2,
} from "./r2";

const { send, s3ClientConfigs, getSignedUrlMock } = vi.hoisted(() => ({
  send: vi.fn(),
  s3ClientConfigs: [] as Array<Record<string, unknown>>,
  getSignedUrlMock: vi.fn(async (client: { config?: Record<string, unknown> }) => {
    const endpoint = String(client?.config?.endpoint ?? "https://signed.example");
    return `${endpoint.replace(/\/+$/, "")}/signed`;
  }),
}));

vi.mock("@aws-sdk/client-s3", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@aws-sdk/client-s3")>()),
  S3Client: class {
    config: Record<string, unknown>;
    send = send;
    constructor(config: Record<string, unknown>) {
      this.config = config;
      s3ClientConfigs.push(config);
    }
  },
}));

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: getSignedUrlMock,
}));

describe("bounded R2 reads", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    send.mockReset();
    s3ClientConfigs.length = 0;
    getSignedUrlMock.mockClear();
    resetR2Clients();
    vi.stubEnv("R2_ACCOUNT_ID", "unit-account");
    vi.stubEnv("R2_ACCESS_KEY_ID", "unit-access");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "unit-secret");
    vi.stubEnv("R2_BUCKET", "unit-media");
    vi.stubEnv("GENERATION_MEDIA_R2_BUCKET", "unit-generation");
    vi.stubEnv("AGENT_LOG_R2_BUCKET", "unit-logs");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("streams review ranges without storage URLs or caching and rejects active content", async () => {
    const signal = new AbortController().signal;
    send.mockResolvedValueOnce({
      Body: { transformToWebStream: () => new Response("abc").body },
      ContentLength: 3,
      ContentRange: "bytes 2-4/8",
      ContentType: "video/mp4",
    });
    const response = await streamReviewMedia("generation-results/test/0", "bytes=2-4", signal);
    expect(send.mock.calls[0][0].input).toMatchObject({
      Bucket: "unit-generation",
      Range: "bytes=2-4",
    });
    expect(response?.status).toBe(206);
    expect(response?.headers.get("cache-control")).toContain("no-store");
    expect(response?.headers.get("location")).toBeNull();
    expect(await response?.text()).toBe("abc");
    send.mockResolvedValueOnce({ Body: Readable.from(["abc"]), ContentType: "image/svg+xml" });
    expect(await streamReviewMedia("private", undefined, signal)).toBeNull();
  });

  it("writes and retains composed media in the bucket used on later reads and cleanup", async () => {
    const key = "generation-results/task/composition-logo/0";
    send.mockResolvedValue({});
    await uploadToR2({ key, data: Buffer.from("artwork"), contentType: "image/png" });
    expect(send.mock.calls[0]?.[0].input).toMatchObject({ Bucket: "unit-generation", Key: key });
  });

  it("falls back to the configured default bucket when no generation override is set", async () => {
    vi.stubEnv("GENERATION_MEDIA_R2_BUCKET", "");
    send.mockResolvedValue({ Body: Readable.from([Buffer.from("new-only")]) });
    expect(await readR2Bytes("generation-results/new-task/0", 20)).toEqual(Buffer.from("new-only"));
    expect(send.mock.calls[0]![0].input).toEqual({
      Bucket: "unit-media",
      Key: "generation-results/new-task/0",
    });
  });

  it("rejects a pre-aborted read without sending a request", async () => {
    const reason = new Error("Agent cancelled");
    await expect(readR2Bytes("uploads/image", 4, AbortSignal.abort(reason))).rejects.toBe(reason);
    expect(send).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels an in-flight GetObject request", async () => {
    const controller = new AbortController();
    const reason = new Error("Agent cancelled");
    send.mockImplementation(
      (_command, { abortSignal }: { abortSignal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          abortSignal.addEventListener("abort", () => reject(new Error("socket closed")));
        }),
    );
    const read = readR2Bytes("uploads/image", 4, controller.signal);
    const rejected = expect(read).rejects.toBe(reason);
    controller.abort(reason);
    await rejected;
    expect(send.mock.calls[0]![1].abortSignal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels a body read after bytes arrive and preserves the caller's reason", async () => {
    const controller = new AbortController();
    const reason = new Error("Agent cancelled");
    const body = new PassThrough();
    body.write(Buffer.from("ab"));
    send.mockResolvedValue({ Body: body });
    const read = readR2Bytes("uploads/image", 4, controller.signal);
    const rejected = expect(read).rejects.toBe(reason);
    await vi.advanceTimersByTimeAsync(0);
    expect(body.readableLength).toBe(0);
    controller.abort(reason);
    await rejected;
    expect(body.destroyed).toBe(true);
    expect(send.mock.calls[0]![1].abortSignal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("destroys a body returned just after cancellation", async () => {
    const controller = new AbortController();
    const body = new PassThrough();
    const reason = new Error("Agent cancelled");
    send.mockImplementation(async () => {
      controller.abort(reason);
      return { Body: body };
    });
    await expect(readR2Bytes("uploads/image", 4, controller.signal)).rejects.toBe(reason);
    expect(body.destroyed).toBe(true);
  });

  it("keeps the 30-second timeout while waiting for GetObject", async () => {
    send.mockImplementation(
      (_command, { abortSignal }: { abortSignal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          abortSignal.addEventListener("abort", () => reject(new Error("socket closed")));
        }),
    );
    const read = readR2Bytes("uploads/image", 4);
    const rejected = expect(read).rejects.toMatchObject({
      name: "TimeoutError",
      message: "R2 read timed out",
    });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(send.mock.calls[0]![1].abortSignal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await rejected;
    expect(send.mock.calls[0]![1].abortSignal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the 30-second timeout through a stalled body read", async () => {
    const body = new PassThrough();
    send.mockResolvedValue({ Body: body });
    const read = readR2Bytes("uploads/image", 4);
    const rejected = expect(read).rejects.toMatchObject({
      name: "TimeoutError",
      message: "R2 read timed out",
    });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(body.destroyed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await rejected;
    expect(body.destroyed).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ["uploads/image", "unit-media"],
    ["generation-results/task/0", "unit-generation"],
    ["agent-logs/run.json", "unit-logs"],
  ])(
    "reads %s from its configured bucket without aborting after completion",
    async (key, bucket) => {
      const controller = new AbortController();
      send.mockResolvedValue({ Body: Readable.from([Buffer.from("ab"), Buffer.from("cd")]) });
      expect(await readR2Bytes(key, 4, controller.signal)).toEqual(Buffer.from("abcd"));
      expect(send.mock.calls[0]![0].input).toEqual({ Bucket: bucket, Key: key });
      expect(vi.getTimerCount()).toBe(0);
      controller.abort();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(send.mock.calls[0]![1].abortSignal.aborted).toBe(false);
    },
  );

  it("preserves the size-limit error when aborting destroys the stream", async () => {
    const body = new PassThrough({
      destroy(_error, callback) {
        callback(Object.assign(new Error("connection reset"), { code: "ECONNRESET" }));
      },
    });
    body.write(Buffer.from("abcde"));
    send.mockResolvedValue({ Body: body });
    await expect(readR2Bytes("uploads/image", 4)).rejects.toThrow(
      "Uploaded image exceeds size limit",
    );
    expect(body.destroyed).toBe(true);
    expect(send.mock.calls[0]![1].abortSignal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([undefined, Readable.from([])])("rejects an empty object body", async (body) => {
    send.mockResolvedValue({ Body: body });
    await expect(readR2Bytes("uploads/image", 4)).rejects.toThrow("Uploaded object is empty");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("preserves unrelated stream errors", async () => {
    const reason = new Error("R2 body failed");
    send.mockResolvedValue({
      Body: new Readable({
        read() {
          this.destroy(reason);
        },
      }),
    });
    await expect(readR2Bytes("uploads/image", 4)).rejects.toBe(reason);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses S3_PRESIGN_ENDPOINT and defaults S3_REGION to us-east-1 in S3-compatible mode", async () => {
    vi.stubEnv("S3_ENDPOINT", "http://minio:9000");
    vi.stubEnv("S3_PRESIGN_ENDPOINT", "http://localhost:9000");
    vi.stubEnv("S3_ACCESS_KEY_ID", "minio-key");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "minio-secret");
    vi.stubEnv("S3_BUCKET_NAME", "berryon-media");
    vi.stubEnv("S3_FORCE_PATH_STYLE", "true");
    vi.stubEnv("S3_REGION", "");
    vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");

    send.mockResolvedValue({});
    await uploadToR2({
      key: "projects/p/images/a.png",
      data: Buffer.from("img"),
      contentType: "image/png",
    });

    const uploadRes = await generateUploadUrl("projects/p/images/b.png", "image/png");
    const downloadUrl = await generateDownloadUrl("projects/p/images/b.png");

    expect(s3ClientConfigs[0]).toMatchObject({
      endpoint: "http://minio:9000",
      region: "us-east-1",
      forcePathStyle: true,
    });
    expect(s3ClientConfigs[1]).toMatchObject({
      endpoint: "http://localhost:9000",
      region: "us-east-1",
      forcePathStyle: true,
    });
    expect(uploadRes.uploadUrl).toBe("http://localhost:9000/signed");
    expect(uploadRes.cdnUrl).toBe(
      "http://localhost:8080/media/berryon-media/projects/p/images/b.png",
    );
    expect(downloadUrl).toBe("http://localhost:9000/signed");
  });
});
