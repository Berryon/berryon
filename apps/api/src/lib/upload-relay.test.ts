import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetBucketCorsCommand,
  GetBucketLifecycleConfigurationCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutBucketLifecycleConfigurationCommand,
} from "@aws-sdk/client-s3";
import { Hono } from "hono";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyUploadRelayBucket } from "../../scripts/apply-upload-relay-bucket";
import { servicesMiddleware } from "../middleware/services";
import images from "../routes/ai-images/presign";
import videos from "../routes/ai-videos/presign";
import { presignRoute as assets } from "../routes/assets/presign";
import { marketingToolUploadRoute as marketing } from "../routes/marketing-tools/upload";
import { createMockServices } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { confirmMediaUpload, createMediaUpload } from "./media-upload-service";
import { getUploadRelay, presignRelay, readRelayBytes } from "./upload-relay";

const session = vi.hoisted(() => vi.fn());
vi.mock("./mock-session", () => ({ getSessionOrMock: session }));

beforeEach(() => {
  vi.stubEnv("UPLOAD_RELAY_ENDPOINT", "https://fast.test");
  vi.stubEnv("UPLOAD_RELAY_READ_ENDPOINT", "https://read.test");
  vi.stubEnv("UPLOAD_RELAY_REGION", "us-east-1");
  vi.stubEnv("UPLOAD_RELAY_BUCKET", "relay");
  vi.stubEnv("UPLOAD_RELAY_ACCESS_KEY_ID", "test");
  vi.stubEnv("UPLOAD_RELAY_SECRET_ACCESS_KEY", "test");
  vi.stubEnv("UPLOAD_RELAY_AUDIENCE", "all");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it.each([true, false])(
  "preserves all five presign shapes with relay configured = %s",
  async (enabled) => {
    if (!enabled) {
      for (const key of Object.keys(process.env))
        if (key.startsWith("UPLOAD_RELAY_")) vi.stubEnv(key, undefined);
    }
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    session.mockResolvedValue({ user });
    const app = new Hono()
      .use("*", servicesMiddleware(createMockServices()))
      .route("/images", images)
      .route("/videos", videos)
      .route("/assets", assets)
      .route("/marketing", marketing);
    for (const [path, contentType] of [
      ["/images", "image/png"],
      ["/videos", "video/mp4"],
      ["/assets", "audio/mpeg"],
      ["/marketing", "image/jpeg"],
      ["/marketing/reference", "video/mp4"],
    ]) {
      const response = await app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          filename: "input",
          fileSize: 123,
          contentType,
        }),
      });
      expect(response.status).toBe(200);
      const { data } = (await response.json()) as { data: Record<string, string> };
      expect(Object.keys(data).sort()).toEqual(
        ["cdnUrl", "expiresIn", "key", "uploadUrl", ...(enabled ? ["relayUrl"] : [])].sort(),
      );
      if (!enabled) continue;
      const url = new URL(data.relayUrl);
      expect(url.host).toBe("relay.fast.test");
      expect(url.pathname).toBe(`/uploads${new URL(data.uploadUrl).pathname}`);
      expect(url.searchParams.get("X-Amz-Expires")).toBe(String(data.expiresIn));
      expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    }
  },
);

it("gates by language or country, size, switch, storage mode and signing errors", async () => {
  const sign = (headers: Record<string, string> = {}, size = 10, ttl = 600) =>
    presignRelay(new Headers(headers), "key", "image/jpeg", size, ttl);
  const chinese = { "accept-language": "fr,ZH-Hant;q=0.1" };
  vi.stubEnv("UPLOAD_RELAY_AUDIENCE", "zh");
  expect(await sign()).toEqual({});
  expect(await sign({ "cf-ipcountry": " cn " })).toHaveProperty("relayUrl");
  expect(await sign(chinese)).toHaveProperty("relayUrl");
  expect(await sign(chinese, 100 * 1024 * 1024 + 1)).toEqual({});
  vi.stubEnv("UPLOAD_RELAY_MAX_BYTES", "10");
  expect(await sign(chinese, 11)).toEqual({});
  expect(await sign(chinese, 10, 700000)).toEqual({});
  vi.stubEnv("UPLOAD_RELAY_AUDIENCE", "off");
  expect(await sign(chinese)).toEqual({});
  vi.stubEnv("UPLOAD_RELAY_AUDIENCE", "all");
  vi.stubEnv("STORAGE_DRIVER", "fs");
  expect(getUploadRelay()).toBeUndefined();
  vi.stubEnv("STORAGE_DRIVER", "s3");
  vi.stubEnv("DESKTOP_MODE", "true");
  expect(getUploadRelay()).toBeUndefined();
  vi.stubEnv("DESKTOP_MODE", "false");
  vi.stubEnv("UPLOAD_RELAY_SECRET_ACCESS_KEY", "");
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(await sign()).toEqual({});
  expect(await sign()).toEqual({});
  expect(warning).toHaveBeenCalledTimes(1);
});

it("treats an object disappearing between HEAD and GET as missing", async () => {
  const send = vi.spyOn(getUploadRelay()!.read, "send").mockImplementation(async (command) => {
    if (command instanceof HeadObjectCommand) return { ContentLength: 8 };
    throw Object.assign(new Error(), { $metadata: { httpStatusCode: 404 } });
  });
  await expect(readRelayBytes("manual.pdf", 8)).resolves.toBeNull();
  expect(send).toHaveBeenCalledTimes(2);
});

it.each(["primary", "relay", "missing", "oversize", "wrong-format", "reference"])(
  "validates staged originals from %s",
  async (source) => {
    const user = await createTestUser();
    const { r2Service: r2 } = createMockServices();
    const reference = source === "reference";
    const bytes = reference
      ? Buffer.from("ID3audio")
      : await sharp({ create: { width: 3, height: 5, channels: 3, background: "white" } })
          .png()
          .toBuffer();
    const scope = { userId: user.id, purpose: "marketing" as const };
    const signed = await createMediaUpload(
      {
        ...scope,
        filename: "input",
        contentType: reference ? "audio/mpeg" : "image/png",
        fileSize: bytes.length,
      },
      r2,
    );
    const staging = new URL(signed.uploadUrl).pathname.slice(1);
    if (source === "primary") r2.setObject(staging, bytes);
    vi.stubEnv("UPLOAD_RELAY_AUDIENCE", "off");
    const send = vi.spyOn(getUploadRelay()!.read, "send").mockImplementation(async (command) => {
      if (command instanceof HeadObjectCommand) {
        if (source === "missing")
          throw Object.assign(new Error(), { $metadata: { httpStatusCode: 404 } });
        return { ContentLength: bytes.length + Number(source === "oversize") };
      }
      if (command instanceof GetObjectCommand)
        return {
          Body: Readable.from([source === "wrong-format" ? Buffer.alloc(bytes.length) : bytes]),
        };
      if (command instanceof DeleteObjectCommand) return {};
      throw new Error("Unexpected operation");
    });
    const result = confirmMediaUpload({ ...scope, key: signed.key }, r2);
    if (["missing", "oversize", "wrong-format"].includes(source)) {
      await expect(result).rejects.toMatchObject({ status: 400 });
      expect(r2.getUploadCalls()).toEqual([]);
      expect(send).toHaveBeenCalledTimes(source === "wrong-format" ? 2 : 1);
      return;
    }
    await expect(result).resolves.toMatchObject({
      width: reference ? 0 : 3,
      height: reference ? 0 : 5,
      fileSize: bytes.length,
    });
    expect(r2.getUploadCalls()).toEqual([
      expect.objectContaining({ key: signed.key, data: bytes, onlyIfAbsent: true }),
    ]);
    if (source === "primary") expect(send).not.toHaveBeenCalled();
    else {
      expect(send.mock.calls.map(([command]) => command.constructor.name)).toEqual([
        "HeadObjectCommand",
        "GetObjectCommand",
        "DeleteObjectCommand",
      ]);
      expect(send.mock.calls[0][0].input).toMatchObject({ Key: `uploads/${staging}` });
    }
  },
);

it("merges bucket rules, repeats safely and makes no changes on dry run", async () => {
  let cors = [{ ID: "unrelated" }];
  let lifecycle = [{ ID: "unrelated" }];
  const send = vi.spyOn(getUploadRelay()!.read, "send").mockImplementation(async (command) => {
    if (command instanceof GetBucketCorsCommand) return { CORSRules: cors };
    if (command instanceof GetBucketLifecycleConfigurationCommand) return { Rules: lifecycle };
    if (command instanceof PutBucketCorsCommand)
      cors = command.input.CORSConfiguration!.CORSRules!.map(({ ID, ...rule }) =>
        ID === "unrelated" ? { ID } : rule,
      ) as typeof cors;
    if (command instanceof PutBucketLifecycleConfigurationCommand)
      lifecycle = command.input.LifecycleConfiguration!.Rules! as typeof lifecycle;
    return {};
  });
  const origins = ["https://a.test", "https://b.test"];
  await applyUploadRelayBucket([...origins, "--dry-run"]);
  expect(send).toHaveBeenCalledTimes(2);
  await applyUploadRelayBucket(origins);
  await applyUploadRelayBucket(origins);
  expect(cors).toEqual([
    { ID: "unrelated" },
    expect.objectContaining({
      AllowedOrigins: origins,
      AllowedHeaders: ["content-type"],
      AllowedMethods: ["PUT"],
      MaxAgeSeconds: 3600,
    }),
  ]);
  expect(lifecycle).toEqual([
    { ID: "unrelated" },
    expect.objectContaining({
      Filter: { Prefix: "uploads/" },
      Expiration: { Days: 1 },
      Status: "Enabled",
    }),
  ]);
});
