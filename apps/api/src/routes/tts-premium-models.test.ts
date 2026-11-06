import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { assets, ttsRequests } from "../db/schema";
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
  resolveTtsFalEndpoint,
  TTS_FAL_BRITISH_ENDPOINT,
  TTS_FAL_ELEVENLABS_ENDPOINT,
  TTS_FAL_MINIMAX_ENDPOINT,
  ttsAudioExtension,
} from "./tts";

const CDN_DOMAIN = "cdn.berryon.test";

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

function audioResponse(buffer: Buffer, contentType: string): Response {
  return new Response(buffer, { status: 200, headers: { "content-type": contentType } });
}

async function listRequests() {
  return getDb().select().from(ttsRequests);
}

async function listAssets() {
  return getDb().select().from(assets);
}

describe("premium TTS model mapping", () => {
  it("maps ElevenLabs v4 and MiniMax Speech 2.8 HD inputs to their fal shapes", () => {
    expect(
      buildTtsFalInput({
        model: "elevenlabs-v4",
        text: "[excited] Hello",
        voiceId: "Aria",
        speed: 1.2,
      }),
    ).toEqual({
      apply_text_normalization: "auto",
      output_format: "mp3_44100_128",
      similarity_boost: 0.75,
      stability: 0.5,
      text: "[excited] Hello",
      voice: "Aria",
    });
    expect(
      buildTtsFalInput({
        model: "minimax-speech-2.8",
        text: "Hello",
        voiceId: "Wise_Woman",
        speed: 0.9,
      }),
    ).toEqual({
      language_boost: "English",
      output_format: "url",
      prompt: "Hello",
      voice_setting: {
        english_normalization: true,
        pitch: 0,
        speed: 0.9,
        voice_id: "Wise_Woman",
        vol: 1,
      },
    });
    expect(resolveTtsFalEndpoint({ model: "kokoro", voiceId: "bf_emma" })).toBe(
      TTS_FAL_BRITISH_ENDPOINT,
    );
    expect(resolveTtsFalEndpoint({ model: "elevenlabs-v4", voiceId: "Aria" })).toBe(
      TTS_FAL_ELEVENLABS_ENDPOINT,
    );
    expect(resolveTtsFalEndpoint({ model: "minimax-speech-2.8", voiceId: "Wise_Woman" })).toBe(
      TTS_FAL_MINIMAX_ENDPOINT,
    );
    expect(TTS_FAL_ELEVENLABS_ENDPOINT).toBe("elevenlabs/tts/eleven-v4");
    expect(TTS_FAL_MINIMAX_ENDPOINT).toBe("fal-ai/minimax/speech-2.8-hd");
  });

  it("derives the stored asset extension from the provider content type", () => {
    expect(ttsAudioExtension("audio/wav")).toBe("wav");
    expect(ttsAudioExtension("audio/wave")).toBe("wav");
    expect(ttsAudioExtension("audio/mpeg")).toBe("mp3");
    expect(ttsAudioExtension("audio/mpeg; charset=binary")).toBe("mp3");
    expect(ttsAudioExtension("audio/ogg")).toBe("ogg");
    expect(ttsAudioExtension("audio/mp4")).toBe("m4a");
    expect(ttsAudioExtension("application/octet-stream")).toBe("bin");
  });
});

describe("POST /tts/generate — premium models", () => {
  const mp3Bytes = Buffer.from("ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000fake-mp3", "binary");
  const mp3Url = "https://fal.example.test/premium/audio.mp3";

  beforeEach(() => {
    sessionState.userId = null;
    vi.stubEnv("FAL_KEY", "test-fal-key");
    vi.stubEnv("R2_CDN_DOMAIN", CDN_DOMAIN);
    vi.stubGlobal("fetch", mocks.fetch);
    mocks.subscribe.mockReset();
    mocks.subscribe.mockResolvedValue({ data: { audio: { url: mp3Url } } });
    mocks.fetch.mockReset();
    mocks.fetch.mockImplementation(() => Promise.resolve(audioResponse(mp3Bytes, "audio/mpeg")));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("generates an ElevenLabs v4 MP3 with the curated voice and null duration", async () => {
    const user = await createSessionUser();
    const { app, services } = createTestApp();

    const response = await requestGenerate(app, {
      model: "elevenlabs-v4",
      text: "[excited] A short premium line",
      voiceId: "Aria",
    });

    expect(response.status).toBe(200);
    const json: any = await response.json();
    expect(json.data).toMatchObject({
      title: "tts-elevenlabs-v4-Aria.mp3",
      mimeType: "audio/mpeg",
      durationSeconds: null,
    });
    expect(mocks.subscribe).toHaveBeenCalledWith(TTS_FAL_ELEVENLABS_ENDPOINT, {
      input: {
        apply_text_normalization: "auto",
        output_format: "mp3_44100_128",
        similarity_boost: 0.75,
        stability: 0.5,
        text: "[excited] A short premium line",
        voice: "Aria",
      },
      logs: false,
    });
    const uploads = services.r2Service.getUploadCalls();
    expect(uploads).toHaveLength(1);
    expect(uploads[0].key).toMatch(new RegExp(`^assets/${user.id}/tts-\\d+-[a-f0-9]{8}\\.mp3$`));
    expect(uploads[0].contentType).toBe("audio/mpeg");
    expect((await listAssets())[0]).toMatchObject({
      title: "tts-elevenlabs-v4-Aria.mp3",
      duration: null,
      mimeType: "audio/mpeg",
    });
  });

  it("generates a MiniMax Speech 2.8 HD MP3 through the voice_setting payload", async () => {
    const user = await createSessionUser();
    const { app, services } = createTestApp();

    const response = await requestGenerate(app, {
      model: "minimax-speech-2.8",
      text: "A calm premium line",
      voiceId: "Wise_Woman",
      speed: 0.9,
    });

    expect(response.status).toBe(200);
    const json: any = await response.json();
    expect(json.data).toMatchObject({
      title: "tts-minimax-speech-2.8-Wise_Woman.mp3",
      mimeType: "audio/mpeg",
      durationSeconds: null,
    });
    expect(mocks.subscribe).toHaveBeenCalledWith(TTS_FAL_MINIMAX_ENDPOINT, {
      input: {
        language_boost: "English",
        output_format: "url",
        prompt: "A calm premium line",
        voice_setting: {
          english_normalization: true,
          pitch: 0,
          speed: 0.9,
          voice_id: "Wise_Woman",
          vol: 1,
        },
      },
      logs: false,
    });
    const uploads = services.r2Service.getUploadCalls();
    expect(uploads).toHaveLength(1);
    expect(uploads[0].key).toMatch(new RegExp(`^assets/${user.id}/tts-\\d+-[a-f0-9]{8}\\.mp3$`));
    expect((await listAssets())[0]).toMatchObject({
      userId: user.id,
      title: "tts-minimax-speech-2.8-Wise_Woman.mp3",
      duration: null,
    });
  });

  it.each([
    ["cross-model voice", { model: "elevenlabs-v4", text: "Hi", voiceId: "af_heart" }],
    ["unknown model", { model: "elevenlabs-v5", text: "Hi", voiceId: "Aria" }],
    [
      "ElevenLabs text over its 5000 limit",
      { model: "elevenlabs-v4", text: "x".repeat(5001), voiceId: "Aria" },
    ],
    [
      "MiniMax text over its 10000 limit",
      { model: "minimax-speech-2.8", text: "x".repeat(10001), voiceId: "Wise_Woman" },
    ],
  ])("rejects %s before calling the provider", async (_label, body) => {
    await createSessionUser();
    const { app } = createTestApp();
    const response = await requestGenerate(app, body as Record<string, unknown>);
    expect(response.status).toBe(400);
    expect(mocks.subscribe).not.toHaveBeenCalled();
    expect(await listAssets()).toHaveLength(0);
    expect(await listRequests()).toHaveLength(0);
  });
});
