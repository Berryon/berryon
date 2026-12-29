import { BERRYON_ACCOUNT_LIMITS, SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, expect, it, vi } from "vitest";
import { db, getDb } from "../db";
import { assets, balanceLedger, ttsRequests, userByokKeys } from "../db/schema";
import { getBalanceMicroUsd } from "../lib/balance-service";
import { updateByokSettingsForUser } from "../lib/byok-store";
import * as byok from "../lib/media-byok-context";
import { incrementAssetStorageUsage } from "../lib/storage-service";
import { servicesMiddleware } from "../middleware/services";
import { createMockServices } from "../test/mocks";
import { createTestUser } from "../test/setup";
import ttsRoute from "./tts";

const mocks = vi.hoisted(() => ({ session: vi.fn(), subscribe: vi.fn() }));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: mocks.session }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("synthesizes with a personal key and replays the same finalized asset on retry", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("FAL_KEY", "");
  const owner = await createTestUser({ balanceMicroUsd: 0 });
  mocks.session.mockResolvedValue({ user: owner });
  await updateByokSettingsForUser(owner.id, { falApiKey: "tts-personal" });
  const client = vi.spyOn(byok, "getFalClient").mockImplementation(() => {
    expect(byok.getActiveFalApiKey()).toBe("tts-personal");
    return { subscribe: mocks.subscribe } as unknown as ReturnType<typeof byok.getFalClient>;
  });
  mocks.subscribe.mockResolvedValue({ data: { audio: { url: "https://fal.media/result.mp3" } } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("audio", { headers: { "content-type": "audio/mpeg" } })),
  );
  const services = createMockServices();
  const app = new Hono().use("*", servicesMiddleware(services)).route("/", ttsRoute);
  const request = () =>
    app.request("/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: "Hello",
        model: "elevenlabs-v4",
        voiceId: "Rachel",
        requestKey: "voice-1",
      }),
    });
  const response = await request();
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(200);
  expect(await (await request()).json()).toEqual(body);
  expect(client).toHaveBeenCalledOnce();
  expect(mocks.subscribe).toHaveBeenCalledOnce();
  expect(services.r2Service.getUploadCalls()).toHaveLength(1);
  expect(await db.select().from(assets)).toHaveLength(1);
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});

it("reports a personal key that cannot be read before it records a request", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("FAL_KEY", "server");
  const owner = await createTestUser({ balanceMicroUsd: 0 });
  mocks.session.mockResolvedValue({ user: owner });
  await updateByokSettingsForUser(owner.id, { falApiKey: "tts-personal" });
  await db
    .update(userByokKeys)
    .set({ encryptedKey: "v1:unreadable" })
    .where(eq(userByokKeys.userId, owner.id));
  const app = new Hono().use("*", servicesMiddleware(createMockServices())).route("/", ttsRoute);
  const response = await app.request("/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text: "Hello",
      model: "elevenlabs-v4",
      voiceId: "Rachel",
      requestKey: "voice-1",
    }),
  });
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({
    error: {
      code: "MODEL_PROVIDER_UNAVAILABLE",
      message: expect.stringContaining("Re-save it in Settings"),
    },
  });
  expect(await db.select().from(ttsRequests)).toHaveLength(0);
});

async function setup(balanceMicroUsd = SIGNUP_BONUS_MICRO_USD, selfHost = false) {
  vi.stubEnv("SELF_HOST_MODE", String(selfHost));
  vi.stubEnv("FAL_KEY", "server");
  const { id } = await createTestUser({ balanceMicroUsd });
  mocks.session.mockResolvedValue({ user: { id } });
  vi.spyOn(byok, "getFalClient").mockReturnValue({
    subscribe: mocks.subscribe,
  } as unknown as ReturnType<typeof byok.getFalClient>);
  mocks.subscribe.mockResolvedValue({ data: { audio: { url: "https://fal.media/result.mp3" } } });
  const download = vi.fn(
    async () => new Response("audio", { headers: { "content-type": "audio/mpeg" } }),
  );
  vi.stubGlobal("fetch", download);
  const services = createMockServices();
  const app = new Hono().use("*", servicesMiddleware(services)).route("/", ttsRoute);
  const post = (requestKey = "voice-1", approvedMicroUsd?: number) =>
    app.request("/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: "Hello world",
        model: "elevenlabs-v4",
        voiceId: "Rachel",
        requestKey,
        approvedMicroUsd,
      }),
    });
  return { id, post, download, storage: services.r2Service };
}

it("enforces the voiceover cap before admission and preserves free idempotent replay", async () => {
  const { post } = await setup(1320);
  const stale = await post("voice-1", 1319);
  expect(stale.status).toBe(409);
  expect(await stale.json()).toMatchObject({
    error: { code: "QUOTE_CHANGED", details: { microUsd: 1320 } },
  });
  expect(mocks.subscribe).not.toHaveBeenCalled();
  expect(await db.select().from(ttsRequests)).toHaveLength(0);
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
  const accepted = await post("voice-1", 1320);
  expect(accepted.status).toBe(200);
  expect(await (await post("voice-1", 0)).json()).toEqual(await accepted.json());
  expect(mocks.subscribe).toHaveBeenCalledOnce();
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

it.each([false, true])(
  "replays a completed voiceover when the billing mode changes from self-host=%s",
  async (selfHost) => {
    const { id, post, download, storage } = await setup(1320, selfHost);
    const original = await post("voice-1", selfHost ? 0 : 1320);
    expect(original.status).toBe(200);
    vi.stubEnv("SELF_HOST_MODE", String(!selfHost));
    const replay = await post("voice-1", 0);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual(await original.json());
    expect(mocks.subscribe).toHaveBeenCalledOnce();
    expect(download).toHaveBeenCalledOnce();
    expect(storage.getUploadCalls()).toHaveLength(1);
    expect(await db.select().from(assets)).toHaveLength(1);
    expect(await db.select().from(balanceLedger)).toHaveLength(selfHost ? 0 : 1);
    expect(await getBalanceMicroUsd(id)).toBe(selfHost ? 1320 : 0);
  },
);

it("preserves the original charge and enforces a lower cap on unfinished storage retries", async () => {
  const { id, post, storage } = await setup(1320);
  storage.setFailure(true);
  expect((await post("voice-1", 1320)).status).toBe(502);
  storage.setFailure(false);
  const stale = await post("voice-1", 1319);
  expect(stale.status).toBe(409);
  expect(await stale.json()).toMatchObject({ error: { code: "QUOTE_CHANGED" } });
  expect(await db.select().from(ttsRequests)).toMatchObject([
    { status: "failed", attemptCount: 1 },
  ]);
  expect(await getBalanceMicroUsd(id)).toBe(1320);
  expect((await post("voice-1", 1320)).status).toBe(200);
  expect(mocks.subscribe).toHaveBeenCalledOnce();
  expect(await getBalanceMicroUsd(id)).toBe(0);
});

it("rejects insufficient funds before synthesis with the quoted charge", async () => {
  const { post } = await setup(1319);
  const res = await post();
  expect(res.status).toBe(402);
  expect(await res.json()).toMatchObject({
    error: {
      code: "INSUFFICIENT_BALANCE",
      details: { requiredMicroUsd: 1320, balanceMicroUsd: 1319 },
    },
  });
  expect(mocks.subscribe).not.toHaveBeenCalled();
  expect(await db.select().from(ttsRequests)).toHaveLength(0);
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});

it("charges a completed cloud asset once and replays even after draining the balance", async () => {
  const { id, post } = await setup(1320);
  const result = await post();
  expect(result.status).toBe(200);
  expect(await (await post()).json()).toEqual(await result.json());
  expect(mocks.subscribe).toHaveBeenCalledOnce();
  const [row] = await db.select().from(ttsRequests);
  expect(await db.select().from(balanceLedger)).toMatchObject([
    {
      type: "tts",
      userId: id,
      amountMicroUsd: -1320,
      balanceBeforeMicroUsd: 1320,
      balanceAfterMicroUsd: 0,
      metadata: {
        requestId: row.id,
        assetId: row.assetId,
        model: "elevenlabs-v4",
        voiceId: "Rachel",
        supplierMicroUsd: 1100,
        charCount: 11,
      },
    },
  ]);
  expect(await getBalanceMicroUsd(id)).toBe(0);
});

it("exempts self-host server credentials even without a personal key", async () => {
  const { post } = await setup(0, true);
  expect((await post()).status).toBe(200);
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});

it.each(["provider", "download", "upload", "storage", "final quota"])(
  "does not charge on %s failure",
  async (stage) => {
    const { id, post, download, storage } = await setup();
    const fillStorage = () =>
      incrementAssetStorageUsage(id, "audio", BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes);
    if (stage === "provider") mocks.subscribe.mockRejectedValueOnce(new Error("unavailable"));
    if (stage === "download") download.mockResolvedValueOnce(new Response(null, { status: 503 }));
    if (stage === "upload") storage.setFailure(true);
    if (stage === "storage") await fillStorage();
    if (stage === "final quota")
      download.mockImplementationOnce(async () => {
        await fillStorage();
        return new Response("audio", { headers: { "content-type": "audio/mpeg" } });
      });
    expect((await post()).status).toBe(stage === "storage" || stage === "final quota" ? 402 : 502);
    if (stage === "storage") expect(mocks.subscribe).not.toHaveBeenCalled();
    expect(await getBalanceMicroUsd(id)).toBe(SIGNUP_BONUS_MICRO_USD);
    expect(await db.select().from(balanceLedger)).toHaveLength(0);
    expect(await db.select().from(assets)).toHaveLength(0);
  },
);

it("reuses a provider URL across a failed upload and reports Retry-After for new work", async () => {
  vi.stubEnv("TTS_DAILY_LIMIT", "1");
  const { post, storage } = await setup();
  storage.setFailure(true);
  expect((await post()).status).toBe(502);
  storage.setFailure(false);
  expect((await post()).status).toBe(200);
  const denied = await post("voice-2");
  expect(denied.status).toBe(429);
  const seconds = Number(denied.headers.get("Retry-After"));
  expect(Number.isInteger(seconds) && seconds >= 1 && seconds <= 86400).toBe(true);
  expect(await denied.json()).toMatchObject({
    error: { code: "RATE_LIMITED", details: { window: "day", retryAfterSeconds: seconds } },
  });
  expect(mocks.subscribe).toHaveBeenCalledOnce();
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

it("blocks requestKey payload bait-and-switch and unsettled overdraft farming across failed post-synthesis rows", async () => {
  vi.stubEnv("SELF_HOST_MODE", "false");
  vi.stubEnv("FAL_KEY", "server");
  const { id } = await createTestUser({ balanceMicroUsd: 1_200_000 });
  mocks.session.mockResolvedValue({ user: { id } });
  vi.spyOn(byok, "getFalClient").mockReturnValue({
    subscribe: mocks.subscribe,
  } as unknown as ReturnType<typeof byok.getFalClient>);
  mocks.subscribe.mockResolvedValue({ data: { audio: { url: "https://fal.media/minimax.mp3" } } });
  const download = vi.fn(
    async () => new Response("audio", { headers: { "content-type": "audio/mpeg" } }),
  );
  vi.stubGlobal("fetch", download);
  const services = createMockServices();
  const app = new Hono().use("*", servicesMiddleware(services)).route("/", ttsRoute);

  // Trigger a post-synthesis storage quota rejection after MiniMax synthesis succeeds ($1.20 quote).
  download.mockImplementationOnce(async () => {
    await incrementAssetStorageUsage(
      id,
      "audio",
      BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes,
    );
    return new Response("audio", { headers: { "content-type": "audio/mpeg" } });
  });
  const firstRes = await app.request("/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text: "a".repeat(10_000),
      model: "minimax-speech-2.8",
      voiceId: "Wise_Woman",
      requestKey: "bait-key",
    }),
  });
  expect(firstRes.status).toBe(402);

  // Counterexample 1A: retrying the same requestKey with a cheap Kokoro payload must return 409 mismatch.
  const mismatchRes = await app.request("/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text: "x",
      model: "kokoro",
      voiceId: "af_heart",
      requestKey: "bait-key",
    }),
  });
  expect(mismatchRes.status).toBe(409);
  expect(await mismatchRes.json()).toMatchObject({
    error: { code: "TTS_REQUEST_KEY_MISMATCH" },
  });

  // Counterexample 1B: starting a second new key while the unsettled $1.20 row exists must fail with 402
  // instead of allowing N failed providerAudioUrl rows to overdraft later.
  const secondKeyRes = await app.request("/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text: "hello",
      model: "kokoro",
      voiceId: "af_heart",
      requestKey: "second-key",
    }),
  });
  expect(secondKeyRes.status).toBe(402);
  expect(mocks.subscribe).toHaveBeenCalledOnce();
});

it("replays a committed voiceover when the completion acknowledgement was lost", async () => {
  const { post, storage } = await setup();
  const database = getDb();
  const transaction = database.transaction.bind(database);
  vi.spyOn(database, "transaction")
    .mockImplementationOnce(transaction)
    .mockImplementationOnce(async (callback, config) => {
      await transaction(callback, config);
      throw new Error("Commit acknowledgement lost");
    });
  const response = await post();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(await (await post()).json());
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(storage.getUploadCalls()).toHaveLength(1);
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
  expect(await db.select().from(ttsRequests)).toMatchObject([{ status: "succeeded" }]);
});

it.each([true, false])(
  "cleans up rolled-back voiceover only if status is readable (%s)",
  async (readable) => {
    const { post, storage } = await setup();
    const database = getDb();
    const transaction = database.transaction.bind(database);
    const spy = vi
      .spyOn(database, "transaction")
      .mockImplementationOnce(transaction)
      .mockRejectedValueOnce(new Error("Completion failed"));
    if (!readable) spy.mockRejectedValueOnce(new Error("Database unavailable"));
    expect((await post()).status).toBe(500);
    expect(storage.getDeleteCalls()).toEqual(readable ? [storage.getUploadCalls()[0].key] : []);
    expect(await db.select().from(balanceLedger)).toHaveLength(0);
  },
);

it("returns a conflict and deletes the stale upload if another voiceover won", async () => {
  const { post, storage } = await setup();
  const database = getDb();
  const transaction = database.transaction.bind(database);
  vi.spyOn(database, "transaction")
    .mockImplementationOnce(transaction)
    .mockImplementationOnce(async (callback, config) => {
      await transaction(async (tx) => {
        await callback(tx);
        await tx
          .update(assets)
          .set({ r2Key: "winner.mp3", r2Url: "https://img.berryon.ai/winner.mp3" });
      }, config);
      throw new Error("another request completed");
    });
  expect((await post()).status).toBe(409);
  expect(storage.getDeleteCalls()).toEqual([storage.getUploadCalls()[0].key]);
  expect((await post()).status).toBe(200);
  expect(storage.getUploadCalls()).toHaveLength(1);
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

it("retains voiceover audio and skips failure writes on a cleanup lock timeout", async () => {
  const { post, storage } = await setup();
  const database = getDb();
  const transaction = database.transaction.bind(database);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await transaction(async (locker) => {
    vi.spyOn(database, "transaction")
      .mockImplementationOnce(transaction)
      .mockImplementationOnce(async () => {
        await locker.select().from(ttsRequests).for("update");
        throw new Error("lost connection");
      });
    expect((await post()).status).toBe(500);
  });
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining("retaining uploaded audio"),
    expect.objectContaining({ key: storage.getUploadCalls()[0].key }),
  );
  expect(await db.select().from(ttsRequests)).toMatchObject([{ status: "pending" }]);
});

async function setupMusic(balance = 75000) {
  const { id, storage } = await setup(balance);
  vi.stubEnv("APIMART_API_KEY", "test");
  const taskId = "task_01M24YMN4EV04M84R5QYM77R1E";
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ code: 200, data: [{ task_id: taskId, status: "submitted" }] }),
    );
  vi.stubGlobal("fetch", transport);
  const services = createMockServices();
  const app = new Hono()
    .use("*", servicesMiddleware({ ...services, r2Service: storage }))
    .route("/", ttsRoute);
  const post = (patch: Record<string, unknown> = {}) =>
    app.request("/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: "music",
        text: "Warm piano",
        instrumental: true,
        durationSeconds: 30,
        requestKey: "music-1",
        approvedMicroUsd: 75000,
        ...patch,
      }),
    });
  return { post, transport, id, taskId, storage };
}

it("admits and moderates once, polls without consuming retries, then reuses a failed download", async () => {
  const { id, post, transport, taskId, storage } = await setupMusic();
  const policy = await import("../lib/generation-task-service-helpers");
  const review = vi.spyOn(policy, "assertGenerationPromptModerated").mockResolvedValue();
  expect((await post({ approvedMicroUsd: 74999 })).status).toBe(409);
  expect(transport).not.toHaveBeenCalled();
  expect((await post()).status).toBe(202);
  expect((await post({ instrumental: false })).status).toBe(409);
  expect((await post({ approvedMicroUsd: 1 })).status).toBe(409);
  for (let i = 0; i < 4; i++) {
    transport.mockResolvedValueOnce(
      Response.json({ code: 200, data: { id: taskId, status: "processing" } }),
    );
    expect((await post()).status).toBe(202);
  }
  transport
    .mockResolvedValueOnce(
      Response.json({
        code: 200,
        data: {
          id: taskId,
          status: "completed",
          result: { music: [{ duration: 119.8, audio_url: "https://example.com/result.mp3" }] },
        },
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response("audio", { headers: { "content-type": "audio/mpeg" } }));
  expect((await post()).status).toBe(502);
  expect(await getBalanceMicroUsd(id)).toBe(75000);
  const response = await post();
  const body = await response.json();
  expect(body).toMatchObject({
    success: true,
    data: { durationSeconds: 120, mimeType: "audio/mpeg" },
  });
  expect(await (await post()).json()).toEqual(body);
  expect(review).toHaveBeenCalledExactlyOnceWith({ prompt: "Warm piano" });
  expect(transport.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  expect(storage.getUploadCalls()).toHaveLength(1);
  expect(await getBalanceMicroUsd(id)).toBe(0);
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

it("fails closed before synthesis when the generation policy blocks a clip", async () => {
  const { post, transport } = await setupMusic();
  const policy = await import("../lib/generation-task-service-helpers");
  vi.spyOn(policy, "assertGenerationPromptModerated").mockRejectedValue(new Error("blocked"));
  expect((await post()).status).toBe(403);
  expect(transport).not.toHaveBeenCalled();
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});

it("checks balance before submitting a clip", async () => {
  const { post, transport } = await setupMusic(74999);
  expect((await post()).status).toBe(402);
  expect(transport).not.toHaveBeenCalled();
});

it("does not repeat a submission with an ambiguous response", async () => {
  const { post, transport } = await setupMusic();
  transport.mockReset().mockRejectedValueOnce(new Error("connection lost"));
  expect((await post()).status).toBe(502);
  expect(await (await post()).json()).toMatchObject({ error: { code: "AUDIO_SUBMIT_UNKNOWN" } });
  expect(transport).toHaveBeenCalledOnce();
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});

it("serializes duplicate polls and rejects a second reservation while music is running", async () => {
  const { post, transport, taskId } = await setupMusic();
  expect((await post()).status).toBe(202);
  expect((await post({ requestKey: "music-2" })).status).toBe(402);
  let duplicateStatus: number | undefined;
  transport.mockImplementationOnce(async () => {
    duplicateStatus = (await post()).status;
    return Response.json({ code: 200, data: { id: taskId, status: "failed" } });
  });
  expect((await post()).status).toBe(502);
  expect(duplicateStatus).toBe(202);
  expect(transport).toHaveBeenCalledTimes(2);
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});

it.each([0, 5])(
  "resumes after an hour and %i transient poll failures without another submission",
  async (failures) => {
    const { post, transport, id, storage, taskId } = await setupMusic();
    expect((await post()).status).toBe(202);
    transport.mockResolvedValueOnce(
      Response.json({ code: 200, data: { id: taskId, status: "processing" } }),
    );
    expect((await post()).status).toBe(202);
    await db
      .update(ttsRequests)
      .set({ lastAttemptAt: new Date(Date.now() - 3600000) })
      .where(eq(ttsRequests.userId, id));
    for (let i = 0; i < failures; i++) {
      transport.mockRejectedValueOnce(new Error("network offline"));
      expect((await post()).status).toBe(502);
    }
    transport
      .mockResolvedValueOnce(
        Response.json({
          code: 200,
          data: {
            id: taskId,
            status: "completed",
            result: { music: [{ duration: 119.8, audio_url: "https://example.com/result.mp3" }] },
          },
        }),
      )
      .mockResolvedValueOnce(new Response("audio", { headers: { "content-type": "audio/mpeg" } }));
    const tabs = await Promise.all([post(), post()]);
    expect(tabs.some((r) => r.status === 200)).toBe(true);
    const replay = await (await post()).json();
    for (const tab of tabs) {
      if (tab.status === 202) expect(await (await post()).json()).toEqual(replay);
      else expect(await tab.json()).toEqual(replay);
    }
    expect(transport.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
    expect(storage.getUploadCalls()).toHaveLength(1);
    expect(await db.select().from(assets)).toHaveLength(1);
    expect(await db.select().from(balanceLedger)).toHaveLength(1);
    expect(await getBalanceMicroUsd(id)).toBe(0);
  },
);

it("returns byte-identical MP3 success and replay bodies with the stored duration", async () => {
  const { post, download } = await setup();
  const frame = Buffer.alloc(417);
  frame.writeUInt32BE(0xfffb9000);
  download.mockResolvedValueOnce(
    new Response(Buffer.concat(Array(100).fill(frame)), {
      headers: { "content-type": "audio/mpeg" },
    }),
  );
  const initial = await post();
  expect(initial.status).toBe(200);
  const body = await initial.text();
  expect(JSON.parse(body)).toMatchObject({
    success: true,
    data: { durationSeconds: 3, mimeType: "audio/mpeg" },
  });
  const replay = await post();
  expect(replay.status).toBe(200);
  expect(await replay.text()).toBe(body);
  expect(mocks.subscribe).toHaveBeenCalledOnce();
  expect(download).toHaveBeenCalledOnce();
});
