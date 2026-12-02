import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import adminRoute from "../routes/admin";
import { rejectBlockedIp } from "./ip-block";

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => ({
    user: { id: "admin-1", email: "admin@example.com", emailVerified: true, name: "Admin" },
    session: { id: "session-admin-1" },
  })),
  isMockSessionEnabled: vi.fn(() => false),
}));

const app = new Hono()
  .use("/api/*", rejectBlockedIp)
  .get("/api/ping", (c) => c.text("ok"))
  .route("/api/admin", adminRoute);

function request(path: string, ipAddress: string, body?: unknown) {
  return app.request(path, {
    method: body ? "POST" : "GET",
    headers: {
      "cf-connecting-ip": ipAddress,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

beforeEach(() => {
  process.env.ADMIN_EMAILS = "admin@example.com";
});

afterEach(() => {
  // biome-ignore lint/performance/noDelete: process.env keys must be removed, not stringified.
  delete process.env.ADMIN_EMAILS;
});

describe("manual IP blocks", () => {
  it("blocks platform access and keeps the unblock action reachable", async () => {
    const ipAddress = "203.0.113.42";
    expect(
      (await request("/api/admin/ip-blocks/block", ipAddress, { ipAddress: "not-an-ip" })).status,
    ).toBe(400);
    expect((await request("/api/admin/ip-blocks/block", ipAddress, { ipAddress })).status).toBe(
      200,
    );
    expect((await request("/api/ping", ipAddress)).status).toBe(403);
    expect((await request("/api/ping", "203.0.113.43")).status).toBe(200);
    expect((await request("/api/admin/ip-blocks/unblock", ipAddress, { ipAddress })).status).toBe(
      200,
    );
    expect((await request("/api/ping", ipAddress)).status).toBe(200);
  });
});
