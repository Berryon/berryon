import { createHash } from "node:crypto";
import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { createTestUser } from "../test/setup";
import { getSessionOrMock } from "./mock-session";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function createSessionProbeApp() {
  return new Hono().get("/session", async (c) => {
    const session = await getSessionOrMock(c);
    return c.json({
      userId: session?.user.id ?? null,
      email: session?.user.email ?? null,
    });
  });
}

describe("automation admin sessions", () => {
  afterEach(() => {
    process.env.ADMIN_AUTOMATION_TOKEN_SHA256 = undefined;
    process.env.ADMIN_EMAILS = undefined;
  });

  it("maps a configured bearer token to the configured user", async () => {
    const user = await createTestUser({ emailVerified: true, email: "ops-admin@example.com" });
    const token = "local-machine-token";
    process.env.ADMIN_AUTOMATION_TOKEN_SHA256 = hashToken(token);
    process.env.ADMIN_EMAILS = user.email;

    const res = await createSessionProbeApp().request("/session", {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      userId: user.id,
      email: user.email,
    });
  });

  it("rejects an invalid automation bearer token", async () => {
    const user = await createTestUser({ emailVerified: true, email: "ops-admin@example.com" });
    process.env.ADMIN_AUTOMATION_TOKEN_SHA256 = hashToken("expected-token");
    process.env.ADMIN_EMAILS = user.email;

    const res = await createSessionProbeApp().request("/session", {
      headers: { Authorization: "Bearer wrong-token" },
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      userId: null,
      email: null,
    });
  });

  it("uses the first existing admin email from ADMIN_EMAILS", async () => {
    const user = await createTestUser({ emailVerified: true, email: "real-admin@example.com" });
    const token = "local-machine-token";
    process.env.ADMIN_AUTOMATION_TOKEN_SHA256 = hashToken(token);
    process.env.ADMIN_EMAILS = `missing-admin@example.com, ${user.email}`;

    const res = await createSessionProbeApp().request("/session", {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      userId: user.id,
      email: user.email,
    });
  });
});
