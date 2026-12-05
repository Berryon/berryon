import { BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { assets, ttsRequests, userStorageUsage } from "../db/schema";
import { servicesMiddleware } from "../middleware/services";
import { createMockServices } from "../test/mocks";
import { createTestUser } from "../test/setup";

const mocks = vi.hoisted(() => ({
  config: vi.fn(),
  subscribe: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@fal-ai/client", () => ({
  fal: { config: mocks.config, subscribe: mocks.subscribe },
}));

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId
      ? {
          user: { id: sessionState.userId, name: "Test User", email: "tts@example.com" },
          session: { id: `test-session-${sessionState.userId}` },
        }
      : null,
  ),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import ttsRoute, {
  buildTtsFalInput,
  readWavDurationSeconds,
  TTS_FAL_BRITISH_ENDPOINT,
  TTS_FAL_ENDPOINT,
  ttsFalEndpoint,
} from "./tts";

const AUDIO_URL = "https://fal.example.test/kokoro/audio.wav";
const CDN_DOMAIN = "cdn.berryon.test";

type ProviderResult = { data: { audio: { url: string } | null } };

function buildWav(options: { byteRate?: number; dataSize?: number } = {}): Buffer {
  const byteRate = options.byteRate ?? 16000;
  const dataSize = options.dataSize ?? 32000;
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8, "ascii");

  const fmt = Buffer.alloc(24);
  fmt.write("fmt ", 0, "ascii");
  fmt.writeUInt32LE(16, 4);
  fmt.writeUInt16LE(1, 8); // PCM
  fmt.writeUInt16LE(1, 10); // mono
  fmt.writeUInt32LE(8000, 12); // sample rate
  fmt.writeUInt32LE(byteRate, 16);
  fmt.writeUInt16LE(2, 20); // block align
  fmt.writeUInt16LE(16, 22); // bits per sample

  const dataHeader = Buffer.alloc(8);
  dataHeader.write("data", 0, "ascii");
  dataHeader.writeUInt32LE(dataSize, 4);

  return Buffer.concat([header, fmt, dataHeader, Buffer.alloc(dataSize)]);
}

function audioResponse(wav: Buffer, contentType = "audio/wav"): Response {
  return new Response(wav, { status: 200, headers: { "content-type": contentType } });
}

function createTestApp() {
  const services = createMockServices();
  const app = new Hono().use("*", servicesMiddleware(services)).route("/tts", ttsRoute);
  return { app, services };
}

function requestGenerate(app: Hono, body: Record<string, unknown>) {
  return app.request("/tts/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function createSessionUser() {
  const user = await createTestUser();
  sessionState.userId = user.id;
  return user;
}

async function waitFor(predicate: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });
  return { promise, resolve };
}

async function listRequests() {
  return getDb().select().from(ttsRequests);
}

async function listAssets() {
  return getDb().select().from(assets);
}

async function readUsage(userId: string) {
  return getDb().query.userStorageUsage.findFirst({
    where: eq(userStorageUsage.userId, userId),
  });
}

describe("TTS route helpers", () => {
  it("maps the shared input onto the fal Kokoro prompt input", () => {
    expect(
      buildTtsFalInput({ model: "kokoro", text: "Hello", voiceId: "am_puck", speed: 1.25 }),
    ).toEqual({
      prompt: "Hello",
      voice: "am_puck",
      speed: 1.25,
    });
    expect(TTS_FAL_ENDPOINT).toBe("fal-ai/kokoro/american-english");
    expect(TTS_FAL_BRITISH_ENDPOINT).toBe("fal-ai/kokoro/british-english");
  });

  it("routes each advertised voice to the endpoint whose voice union accepts it", () => {
    expect(ttsFalEndpoint("af_heart")).toBe(TTS_FAL_ENDPOINT);
    expect(ttsFalEndpoint("af_bella")).toBe(TTS_FAL_ENDPOINT);
    expect(ttsFalEndpoint("am_michael")).toBe(TTS_FAL_ENDPOINT);
    expect(ttsFalEndpoint("af_nicole")).toBe(TTS_FAL_ENDPOINT);
    expect(ttsFalEndpoint("am_puck")).toBe(TTS_FAL_ENDPOINT);
    expect(ttsFalEndpoint("bf_emma")).toBe(TTS_FAL_BRITISH_ENDPOINT);
    expect(ttsFalEndpoint("bm_george")).toBe(TTS_FAL_BRITISH_ENDPOINT);
  });

  it("reads a WAV duration from the data chunk and byte rate", () => {
    expect(readWavDurationSeconds(buildWav())).toBe(2);
    expect(readWavDurationSeconds(buildWav({ dataSize: 8000, byteRate: 16000 }))).toBe(0.5);
  });

  it("returns null for non-WAV, truncated, and zero-byte-rate buffers", () => {
    expect(readWavDurationSeconds(Buffer.from("not a wav file"))).toBeNull();
    expect(readWavDurationSeconds(buildWav().subarray(0, 8))).toBeNull();
    expect(readWavDurationSeconds(buildWav({ byteRate: 0 }))).toBeNull();
    expect(readWavDurationSeconds(Buffer.alloc(0))).toBeNull();
  });
});

describe("POST /tts/generate", () => {
  beforeEach(() => {
    sessionState.userId = null;
    vi.stubEnv("FAL_KEY", "test-fal-key");
    vi.stubEnv("R2_CDN_DOMAIN", CDN_DOMAIN);
    vi.stubGlobal("fetch", mocks.fetch);
    mocks.subscribe.mockReset();
    mocks.subscribe.mockResolvedValue({ data: { audio: { url: AUDIO_URL } } });
    mocks.fetch.mockReset();
    // A Response body can only be consumed once, so build a fresh one per download.
    mocks.fetch.mockImplementation(() => Promise.resolve(audioResponse(buildWav())));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("stores the generated audio as an audio asset and returns it", async () => {
    const user = await createSessionUser();
    const { app, services } = createTestApp();
    const wav = buildWav();

    const response = await requestGenerate(app, {
      text: "  A calm narration line  ",
      voiceId: "af_bella",
      speed: 1.25,
    });

    expect(response.status).toBe(200);
    const json: any = await response.json();
    expect(json.success).toBe(true);
    expect(json.data).toMatchObject({
      title: "tts-af_bella.wav",
      mimeType: "audio/wav",
      durationSeconds: 2,
    });
    expect(json.data.assetId).toEqual(expect.any(String));

    // fal receives the trimmed prompt and the selected voice/speed; logs stay off.
    expect(mocks.subscribe).toHaveBeenCalledWith(TTS_FAL_ENDPOINT, {
      input: { prompt: "A calm narration line", voice: "af_bella", speed: 1.25 },
      logs: false,
    });
    expect(mocks.fetch).toHaveBeenCalledWith(
      AUDIO_URL,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    const uploads = services.r2Service.getUploadCalls();
    expect(uploads).toHaveLength(1);
    expect(uploads[0].key).toMatch(new RegExp(`^assets/${user.id}/tts-\\d+-[a-f0-9]{8}\\.wav$`));
    expect(uploads[0].contentType).toBe("audio/wav");
    expect(uploads[0].data).toEqual(wav);
    expect(json.data.url).toBe(`https://${CDN_DOMAIN}/${uploads[0].key}`);

    const [asset] = await listAssets();
    expect(asset).toMatchObject({
      userId: user.id,
      teamId: null,
      type: "audio",
      title: "tts-af_bella.wav",
      r2Key: uploads[0].key,
      r2Url: `https://${CDN_DOMAIN}/${uploads[0].key}`,
      mimeType: "audio/wav",
      width: null,
      height: null,
      duration: 2,
      fileSize: wav.length,
      contentHash: null,
    });
    expect(asset.id).toBe(json.data.assetId);

    expect((await readUsage(user.id))?.totalBytes).toBe(wav.length);

    // The durable admission row is the audit record for this free provider call.
    const [requestRow] = await listRequests();
    expect(requestRow).toMatchObject({
      userId: user.id,
      status: "succeeded",
      attemptCount: 1,
      assetId: json.data.assetId,
      errorCode: null,
      providerAudioUrl: AUDIO_URL,
    });
    expect(requestRow.requestKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(requestRow.completedAt).not.toBeNull();
  });

  it("uses the British endpoint for UK voices", async () => {
    await createSessionUser();
    const { app, services } = createTestApp();

    const response = await requestGenerate(app, { text: "A British line", voiceId: "bf_emma" });

    expect(response.status).toBe(200);
    const json: any = await response.json();
    expect(json.data.title).toBe("tts-bf_emma.wav");
    expect(mocks.subscribe).toHaveBeenCalledWith(TTS_FAL_BRITISH_ENDPOINT, {
      input: { prompt: "A British line", voice: "bf_emma", speed: 1 },
      logs: false,
    });
    expect(services.r2Service.getUploadCalls()).toHaveLength(1);
    const [asset] = await listAssets();
    expect(asset).toMatchObject({ type: "audio", title: "tts-bf_emma.wav" });
  });

  it("requires a session", async () => {
    const { app } = createTestApp();
    const response = await requestGenerate(app, { text: "Hello" });
    expect(response.status).toBe(401);
    expect(mocks.subscribe).not.toHaveBeenCalled();
  });

  it.each([
    ["missing text", {}],
    ["blank text", { text: "   " }],
    ["over-limit text", { text: "x".repeat(1001) }],
    ["unknown voice", { text: "Hi", voiceId: "af_unknown" }],
    ["out-of-range speed", { text: "Hi", speed: 1.6 }],
  ])("rejects %s before calling the provider", async (_label, body) => {
    await createSessionUser();
    const { app } = createTestApp();
    const response = await requestGenerate(app, body as Record<string, unknown>);
    expect(response.status).toBe(400);
    expect(mocks.subscribe).not.toHaveBeenCalled();
    expect(await listAssets()).toHaveLength(0);
    expect(await listRequests()).toHaveLength(0);
  });

  it("reports a missing FAL_KEY as a configuration error", async () => {
    await createSessionUser();
    vi.stubEnv("FAL_KEY", "");
    const { app } = createTestApp();

    const response = await requestGenerate(app, { text: "Hello" });
    expect(response.status).toBe(400);
    const json: any = await response.json();
    expect(json.error.message).toBe("TTS provider is not configured");
    expect(mocks.subscribe).not.toHaveBeenCalled();
  });

  it("reports unconfigured storage before calling the provider", async () => {
    await createSessionUser();
    const { app, services } = createTestApp();
    services.r2Service.setConfigured(false);

    const response = await requestGenerate(app, { text: "Hello" });
    expect(response.status).toBe(503);
    expect(mocks.subscribe).not.toHaveBeenCalled();
  });

  it("maps a throwing provider call to 502 TTS_GENERATION_FAILED and records the failure", async () => {
    await createSessionUser();
    mocks.subscribe.mockRejectedValue(new Error("fal exploded"));
    const { app } = createTestApp();

    const response = await requestGenerate(app, { text: "Hello", requestKey: "throwing-provider" });
    expect(response.status).toBe(502);
    const json: any = await response.json();
    expect(json.error.code).toBe("TTS_GENERATION_FAILED");
    expect(await listAssets()).toHaveLength(0);
    const [requestRow] = await listRequests();
    expect(requestRow).toMatchObject({
      requestKey: "throwing-provider",
      status: "failed",
      attemptCount: 1,
      assetId: null,
      errorCode: "TTS_GENERATION_FAILED",
    });
  });

  it("maps a provider result without an audio url to 502", async () => {
    await createSessionUser();
    mocks.subscribe.mockResolvedValue({ data: { audio: null } });
    const { app } = createTestApp();

    const response = await requestGenerate(app, { text: "Hello" });
    expect(response.status).toBe(502);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect((await listRequests())[0]).toMatchObject({ status: "failed" });
  });

  it("rejects a downloaded file that is not audio", async () => {
    await createSessionUser();
    mocks.fetch.mockResolvedValue(
      new Response("<html>nope</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
    );
    const { app, services } = createTestApp();

    const response = await requestGenerate(app, { text: "Hello" });
    expect(response.status).toBe(502);
    expect(services.r2Service.getUploadCalls()).toHaveLength(0);
    expect(await listAssets()).toHaveLength(0);
    expect((await listRequests())[0]).toMatchObject({ status: "failed" });
  });

  it("rejects a download larger than the 10 MB cap", async () => {
    await createSessionUser();
    mocks.fetch.mockResolvedValue(audioResponse(Buffer.alloc(10 * 1024 * 1024 + 1)));
    const { app, services } = createTestApp();

    const response = await requestGenerate(app, { text: "Hello" });
    expect(response.status).toBe(502);
    expect(services.r2Service.getUploadCalls()).toHaveLength(0);
  });

  it("surfaces an R2 upload failure without inserting an asset", async () => {
    await createSessionUser();
    const { app, services } = createTestApp();
    services.r2Service.setFailure(true, "R2 down");

    const response = await requestGenerate(app, { text: "Hello" });
    expect(response.status).toBe(502);
    const json: any = await response.json();
    expect(json.error.code).toBe("TTS_UPLOAD_FAILED");
    expect(await listAssets()).toHaveLength(0);
    expect((await listRequests())[0]).toMatchObject({
      status: "failed",
      errorCode: "TTS_UPLOAD_FAILED",
    });
  });

  it("rejects with INSUFFICIENT_STORAGE before the provider when the estimated write exceeds quota", async () => {
    const user = await createSessionUser();
    await getDb()
      .insert(userStorageUsage)
      .values({ userId: user.id, totalBytes: BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free });
    const { app, services } = createTestApp();

    const response = await requestGenerate(app, { text: "Hello" });
    expect(response.status).toBe(402);
    const json: any = await response.json();
    expect(json.error.code).toBe("INSUFFICIENT_STORAGE");

    // No paid provider call, no object, no dangling pending row.
    expect(mocks.subscribe).not.toHaveBeenCalled();
    expect(services.r2Service.getUploadCalls()).toHaveLength(0);
    expect(services.r2Service.getDeleteCalls()).toHaveLength(0);
    expect(await listAssets()).toHaveLength(0);
    expect(await listRequests()).toHaveLength(0);
    expect((await readUsage(user.id))?.totalBytes).toBe(
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free,
    );
  });

  it("rate limits the request after the per-minute cap", async () => {
    await createSessionUser();
    const { app } = createTestApp();

    for (let index = 0; index < 20; index += 1) {
      expect((await requestGenerate(app, { text: `line ${index}` })).status).toBe(200);
    }
    const limited = await requestGenerate(app, { text: "one too many" });
    expect(limited.status).toBe(429);
    const json: any = await limited.json();
    expect(json.error.code).toBe("RATE_LIMITED");
    expect(json.error.message).toContain("minute");
    expect(await listAssets()).toHaveLength(20);
    expect(await listRequests()).toHaveLength(20);
  });

  describe("TTS idempotency, retry and persistent budget", () => {
    it("replays the stored asset for a repeated requestKey without calling the provider again", async () => {
      await createSessionUser();
      const { app, services } = createTestApp();

      const first = await requestGenerate(app, { text: "Hello", requestKey: "replay-key" });
      expect(first.status).toBe(200);
      const firstJson: any = await first.json();

      const replay = await requestGenerate(app, { text: "Hello", requestKey: "replay-key" });
      expect(replay.status).toBe(200);
      const replayJson: any = await replay.json();

      expect(replayJson.data).toEqual(firstJson.data);
      expect(mocks.subscribe).toHaveBeenCalledTimes(1);
      expect(mocks.fetch).toHaveBeenCalledTimes(1);
      expect(services.r2Service.getUploadCalls()).toHaveLength(1);
      expect(await listAssets()).toHaveLength(1);
      const requestRows = await listRequests();
      expect(requestRows).toHaveLength(1);
      expect(requestRows[0]).toMatchObject({ status: "succeeded", attemptCount: 1 });
    });

    it("returns 409 for a concurrent duplicate requestKey, then replays the winner", async () => {
      await createSessionUser();
      const { app, services } = createTestApp();
      const provider = deferred<ProviderResult>();
      mocks.subscribe.mockImplementation(() => provider.promise);

      const first = requestGenerate(app, { text: "Hello", requestKey: "same-key" });
      await waitFor(() => mocks.subscribe.mock.calls.length === 1, "first provider call");

      const duplicate = await requestGenerate(app, { text: "Hello", requestKey: "same-key" });
      expect(duplicate.status).toBe(409);
      const duplicateJson: any = await duplicate.json();
      expect(duplicateJson.error.code).toBe("CONFLICT");
      expect(mocks.subscribe).toHaveBeenCalledTimes(1);

      provider.resolve({ data: { audio: { url: AUDIO_URL } } });
      const firstResponse = await first;
      expect(firstResponse.status).toBe(200);
      const firstJson: any = await firstResponse.json();

      // The retry after completion is the replay: same asset, no second provider call.
      const replay = await requestGenerate(app, { text: "Hello", requestKey: "same-key" });
      expect(replay.status).toBe(200);
      const replayJson: any = await replay.json();
      expect(replayJson.data.assetId).toBe(firstJson.data.assetId);

      expect(mocks.subscribe).toHaveBeenCalledTimes(1);
      expect(services.r2Service.getUploadCalls()).toHaveLength(1);
      expect(await listAssets()).toHaveLength(1);
      expect(await listRequests()).toHaveLength(1);
    });

    it("rejects a duplicate requestKey while its pending row is fresh", async () => {
      const user = await createSessionUser();
      await getDb().insert(ttsRequests).values({
        userId: user.id,
        requestKey: "pending-key",
        status: "pending",
        attemptCount: 1,
      });
      const { app } = createTestApp();

      const response = await requestGenerate(app, { text: "Hello", requestKey: "pending-key" });
      expect(response.status).toBe(409);
      expect(mocks.subscribe).not.toHaveBeenCalled();
      expect(await listAssets()).toHaveLength(0);
    });

    it("retries a failed request with the same requestKey on the same row", async () => {
      await createSessionUser();
      const { app } = createTestApp();

      mocks.subscribe.mockRejectedValueOnce(new Error("fal exploded"));
      const first = await requestGenerate(app, { text: "Hello", requestKey: "retry-key" });
      expect(first.status).toBe(502);
      const [failedRow] = await listRequests();
      expect(failedRow).toMatchObject({ status: "failed", attemptCount: 1 });

      const retried = await requestGenerate(app, { text: "Hello", requestKey: "retry-key" });
      expect(retried.status).toBe(200);
      const retriedJson: any = await retried.json();

      const [retriedRow] = await listRequests();
      expect(retriedRow.id).toBe(failedRow.id);
      expect(retriedRow).toMatchObject({
        status: "succeeded",
        attemptCount: 2,
        assetId: retriedJson.data.assetId,
        errorCode: null,
      });
      expect(mocks.subscribe).toHaveBeenCalledTimes(2);
      expect(await listAssets()).toHaveLength(1);
    });

    it("retries a stale pending request after the two minute window", async () => {
      const user = await createSessionUser();
      const staleCreatedAt = new Date(Date.now() - 3 * 60_000);
      const [staleRow] = await getDb()
        .insert(ttsRequests)
        .values({
          userId: user.id,
          requestKey: "stale-key",
          status: "pending",
          attemptCount: 1,
          createdAt: staleCreatedAt,
          lastAttemptAt: staleCreatedAt,
        })
        .returning();
      const { app } = createTestApp();

      const response = await requestGenerate(app, { text: "Hello", requestKey: "stale-key" });
      expect(response.status).toBe(200);
      expect(mocks.subscribe).toHaveBeenCalledTimes(1);

      const [row] = await listRequests();
      expect(row.id).toBe(staleRow.id);
      expect(row).toMatchObject({ status: "succeeded", attemptCount: 2 });
      expect(await listAssets()).toHaveLength(1);
    });

    it("blocks retries after the attempt limit", async () => {
      const user = await createSessionUser();
      await getDb().insert(ttsRequests).values({
        userId: user.id,
        requestKey: "exhausted-key",
        status: "failed",
        attemptCount: 3,
        errorCode: "TTS_GENERATION_FAILED",
      });
      const { app } = createTestApp();

      const response = await requestGenerate(app, { text: "Hello", requestKey: "exhausted-key" });
      expect(response.status).toBe(429);
      const json: any = await response.json();
      expect(json.error.code).toBe("RATE_LIMITED");
      expect(mocks.subscribe).not.toHaveBeenCalled();
    });

    it("rejects a succeeded replay when the stored asset was deleted", async () => {
      await createSessionUser();
      const { app } = createTestApp();

      const first = await requestGenerate(app, { text: "Hello", requestKey: "deleted-key" });
      expect(first.status).toBe(200);
      const firstJson: any = await first.json();

      await getDb().delete(assets).where(eq(assets.id, firstJson.data.assetId));

      const replay = await requestGenerate(app, { text: "Hello", requestKey: "deleted-key" });
      expect(replay.status).toBe(409);
      const replayJson: any = await replay.json();
      expect(replayJson.error.code).toBe("CONFLICT");
      expect(mocks.subscribe).toHaveBeenCalledTimes(1);
      expect(await listAssets()).toHaveLength(0);
    });

    it("enforces the daily budget from the database before the provider", async () => {
      vi.stubEnv("TTS_DAILY_LIMIT", "2");
      await createSessionUser();
      const { app } = createTestApp();

      expect((await requestGenerate(app, { text: "one", requestKey: "day-1" })).status).toBe(200);
      expect((await requestGenerate(app, { text: "two", requestKey: "day-2" })).status).toBe(200);

      const limited = await requestGenerate(app, { text: "three", requestKey: "day-3" });
      expect(limited.status).toBe(429);
      const json: any = await limited.json();
      expect(json.error.code).toBe("RATE_LIMITED");
      expect(json.error.message).toContain("Daily");

      expect(mocks.subscribe).toHaveBeenCalledTimes(2);
      expect(await listAssets()).toHaveLength(2);
      expect(await listRequests()).toHaveLength(2);
    });

    it("does not take over a stale request that just entered its retry attempt (R1)", async () => {
      const user = await createSessionUser();
      const staleCreatedAt = new Date(Date.now() - 3 * 60_000);
      await getDb().insert(ttsRequests).values({
        userId: user.id,
        requestKey: "lease-key",
        status: "pending",
        attemptCount: 1,
        createdAt: staleCreatedAt,
        lastAttemptAt: staleCreatedAt,
      });
      const { app } = createTestApp();
      const provider = deferred<ProviderResult>();
      mocks.subscribe.mockImplementation(() => provider.promise);

      const first = requestGenerate(app, { text: "Hello", requestKey: "lease-key" });
      await waitFor(() => mocks.subscribe.mock.calls.length === 1, "first retry provider call");

      // The retry above refreshed last_attempt_at, so an immediate duplicate must stay in-progress.
      const duplicate = await requestGenerate(app, { text: "Hello", requestKey: "lease-key" });
      expect(duplicate.status).toBe(409);
      const duplicateJson: any = await duplicate.json();
      expect(duplicateJson.error.code).toBe("CONFLICT");
      expect(mocks.subscribe).toHaveBeenCalledTimes(1);

      const [leaseRow] = await listRequests();
      expect(leaseRow).toMatchObject({ status: "pending", attemptCount: 2 });
      expect(leaseRow.lastAttemptAt.getTime()).toBeGreaterThan(staleCreatedAt.getTime());

      provider.resolve({ data: { audio: { url: AUDIO_URL } } });
      const firstResponse = await first;
      expect(firstResponse.status).toBe(200);
      expect(mocks.subscribe).toHaveBeenCalledTimes(1);
      expect((await listRequests())[0]).toMatchObject({ status: "succeeded", attemptCount: 2 });
    });

    it("retries only the download after a transient download failure (R2)", async () => {
      await createSessionUser();
      const { app } = createTestApp();
      mocks.fetch.mockResolvedValueOnce(new Response("unavailable", { status: 503 }));

      const first = await requestGenerate(app, { text: "Hello", requestKey: "download-retry" });
      expect(first.status).toBe(502);
      expect((await listRequests())[0]).toMatchObject({
        status: "failed",
        providerAudioUrl: AUDIO_URL,
      });

      const retried = await requestGenerate(app, { text: "Hello", requestKey: "download-retry" });
      expect(retried.status).toBe(200);
      expect(mocks.subscribe).toHaveBeenCalledTimes(1);
      expect(await listAssets()).toHaveLength(1);
      expect((await listRequests())[0]).toMatchObject({ status: "succeeded", attemptCount: 2 });
    });

    it("clears an expired provider result and synthesizes again on a later retry (R2)", async () => {
      await createSessionUser();
      const { app } = createTestApp();
      mocks.fetch.mockResolvedValueOnce(new Response("gone", { status: 404 }));

      const first = await requestGenerate(app, { text: "Hello", requestKey: "expired-result" });
      expect(first.status).toBe(502);
      const firstJson: any = await first.json();
      expect(firstJson.error.code).toBe("TTS_PROVIDER_RESULT_EXPIRED");
      expect((await listRequests())[0]).toMatchObject({
        status: "failed",
        errorCode: "TTS_PROVIDER_RESULT_EXPIRED",
        providerAudioUrl: null,
      });

      // The URL was discarded, so this retry synthesizes again and the download now succeeds.
      const retried = await requestGenerate(app, { text: "Hello", requestKey: "expired-result" });
      expect(retried.status).toBe(200);
      expect(mocks.subscribe).toHaveBeenCalledTimes(2);
      expect(await listAssets()).toHaveLength(1);
    });

    it("retries storage failures without a second synthesis (R2)", async () => {
      await createSessionUser();
      const { app, services } = createTestApp();
      services.r2Service.setFailure(true, "R2 down");

      const first = await requestGenerate(app, { text: "Hello", requestKey: "upload-retry" });
      expect(first.status).toBe(502);
      const firstJson: any = await first.json();
      expect(firstJson.error.code).toBe("TTS_UPLOAD_FAILED");
      expect((await listRequests())[0]).toMatchObject({
        status: "failed",
        errorCode: "TTS_UPLOAD_FAILED",
        providerAudioUrl: AUDIO_URL,
      });

      services.r2Service.setFailure(false);
      const retried = await requestGenerate(app, { text: "Hello", requestKey: "upload-retry" });
      expect(retried.status).toBe(200);
      expect(mocks.subscribe).toHaveBeenCalledTimes(1);
      // One failed upload + one successful retry; no second provider call.
      expect(services.r2Service.getUploadCalls()).toHaveLength(2);
      expect(await listAssets()).toHaveLength(1);
    });
  });

  describe("TTS storage finalization and owner-row serialization (F7)", () => {
    it("cleans the R2 orphan and records the failure when the quota re-check rejects the file", async () => {
      const user = await createSessionUser();
      const { app, services } = createTestApp();
      const provider = deferred<ProviderResult>();
      mocks.subscribe.mockImplementation(() => provider.promise);

      const pendingResponse = requestGenerate(app, {
        text: "Hello",
        requestKey: "finalize-quota",
      });
      await waitFor(() => mocks.subscribe.mock.calls.length === 1, "provider call");
      // Admission saw an empty workspace; the workspace fills up before the real size is checked.
      await getDb()
        .insert(userStorageUsage)
        .values({ userId: user.id, totalBytes: BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free });

      provider.resolve({ data: { audio: { url: AUDIO_URL } } });
      const response = await pendingResponse;
      expect(response.status).toBe(402);
      const json: any = await response.json();
      expect(json.error.code).toBe("INSUFFICIENT_STORAGE");

      const uploads = services.r2Service.getUploadCalls();
      expect(uploads).toHaveLength(1);
      expect(services.r2Service.getDeleteCalls()).toContain(uploads[0].key);
      expect(await listAssets()).toHaveLength(0);
      expect((await listRequests())[0]).toMatchObject({
        status: "failed",
        errorCode: "INSUFFICIENT_STORAGE",
      });
      expect((await readUsage(user.id))?.totalBytes).toBe(
        BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free,
      );
    });

    it("serializes concurrent finalizations at the quota boundary so at most one succeeds", async () => {
      const user = await createSessionUser();
      const { app, services } = createTestApp();
      const limitBytes = BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free;
      const wav = buildWav({ dataSize: 400_000 });
      mocks.fetch.mockImplementation(() => Promise.resolve(audioResponse(wav)));
      await getDb()
        .insert(userStorageUsage)
        .values({ userId: user.id, totalBytes: limitBytes - 700_000 });

      const provider = deferred<ProviderResult>();
      mocks.subscribe.mockImplementation(() => provider.promise);

      const first = requestGenerate(app, { text: "Hello", requestKey: "boundary-a" });
      const second = requestGenerate(app, { text: "Hello", requestKey: "boundary-b" });
      await waitFor(() => mocks.subscribe.mock.calls.length === 2, "both provider calls");
      provider.resolve({ data: { audio: { url: AUDIO_URL } } });

      const responses = await Promise.all([first, second]);
      const statuses = responses.map((response) => response.status).sort();
      expect(statuses).toEqual([200, 402]);

      const usage = await readUsage(user.id);
      expect(usage?.totalBytes).toBe(limitBytes - 700_000 + wav.length);
      expect(usage?.totalBytes).toBeLessThanOrEqual(limitBytes);
      expect(await listAssets()).toHaveLength(1);
      expect(services.r2Service.getUploadCalls()).toHaveLength(2);
      // The rejected attempt's uploaded object is removed again.
      expect(services.r2Service.getDeleteCalls()).toHaveLength(1);
      const requestRows = await listRequests();
      expect(requestRows.filter((row) => row.status === "failed")).toHaveLength(1);
      expect(requestRows.filter((row) => row.status === "succeeded")).toHaveLength(1);
    });
  });
});
