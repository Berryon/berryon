import { Hono } from "hono";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { assets } from "../db/schema";
import { updateByokSettingsForUser } from "../lib/byok-store";
import * as byok from "../lib/media-byok-context";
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
});

it("synthesizes with a personal key and replays the same finalized asset on retry", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("FAL_KEY", "");
  const owner = await createTestUser();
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
});
