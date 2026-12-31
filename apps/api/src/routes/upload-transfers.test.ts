import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { uploadTransfers } from "../db/schema";
import { checkRateLimit, resetRateLimitStore } from "../lib/rate-limit";
import route from "./upload-transfers";

const session = vi.hoisted(() => vi.fn());
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: session }));

const data = {
  kind: "audio",
  route: "direct",
  outcome: "ok",
  bytes: 582,
  durationMs: 200,
  relayFailure: "stalled",
};
const post = (body: object = data, country = "cn") =>
  route.request("/", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-ipcountry": country,
      "accept-language": "en-US, zh-Hans;q=0.6",
      "cf-connecting-ip": "192.0.2.5",
    },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  session.mockResolvedValue({ user: { id: "telemetry-user" } });
  vi.stubEnv("UPLOAD_RELAY_ENDPOINT", "https://relay.test");
  vi.stubEnv("UPLOAD_RELAY_REGION", "us-east-1");
  vi.stubEnv("UPLOAD_RELAY_BUCKET", "relay");
  vi.stubEnv("UPLOAD_RELAY_ACCESS_KEY_ID", "test");
  vi.stubEnv("UPLOAD_RELAY_SECRET_ACCESS_KEY", "test");
});

afterEach(() => {
  resetRateLimitStore();
  vi.unstubAllEnvs();
});

it("stores only metrics and normalized coarse audience fields", async () => {
  expect((await post()).status).toBe(204);
  expect(await db.select().from(uploadTransfers)).toEqual([
    {
      ...data,
      country: "CN",
      prefersChinese: true,
      id: expect.any(String),
      createdAt: expect.any(Date),
    },
  ]);
  expect((await post(data, "XX")).status).toBe(204);
  expect(await db.select().from(uploadTransfers)).toContainEqual(
    expect.objectContaining({ country: null }),
  );
});

it("requires a session, a small strict body and a separate rate budget", async () => {
  session.mockResolvedValueOnce(null);
  expect((await post()).status).toBe(401);
  expect((await post({ ...data, userId: "123" })).status).toBe(400);
  expect((await post({ ...data, filename: "f".repeat(2048) })).status).toBe(413);
  for (let i = 0; i < 80; i++)
    checkRateLimit("upload-transfer:telemetry-user", { maxRequests: 80, windowMs: 60_000 });
  expect((await post()).status).toBe(429);
  expect(await db.select().from(uploadTransfers)).toEqual([]);
});

it("acknowledges without recording when the relay is unavailable", async () => {
  vi.stubEnv("UPLOAD_RELAY_ENDPOINT", "");
  expect((await post()).status).toBe(204);
  expect(await db.select().from(uploadTransfers)).toEqual([]);
});
