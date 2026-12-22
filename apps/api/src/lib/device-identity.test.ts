import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { auth } from "../auth";
import { requestLogging } from "../middleware/request-logging";
import {
  DEVICE_ID_COOKIE,
  deviceIdentityMiddleware,
  ensureDeviceIdentity,
} from "./device-identity";
import { requestContext } from "./request-context";

function extractCookiePair(response: Response, name: string): string {
  const raw = response.headers.get("set-cookie") ?? "";
  const match = raw.match(new RegExp(`${name}=([^;]+)`));
  if (!match) throw new Error(`Expected Set-Cookie for ${name}, got: ${raw}`);
  return `${name}=${match[1]}`;
}

describe("Better Auth IP configuration", () => {
  it("prioritizes cf-connecting-ip ahead of proxy headers", () => {
    expect(auth.options.advanced?.ipAddress?.ipAddressHeaders).toEqual([
      "cf-connecting-ip",
      "x-real-ip",
      "x-forwarded-for",
    ]);
  });
});

describe("deviceIdentityMiddleware", () => {
  it("mints a signed HttpOnly device cookie once, reuses it across requests, and replaces forged values", async () => {
    const app = new Hono()
      .use("*", requestLogging())
      .use("/api/*", deviceIdentityMiddleware())
      .get("/api/probe", async (c) => {
        const identity = await ensureDeviceIdentity(c);
        return c.json({
          deviceHash: identity.deviceHash,
          isNew: identity.isNew,
          contextDeviceHash: requestContext.getStore()?.deviceHash ?? null,
        });
      });

    const first = await app.request("/api/probe");
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as {
      deviceHash: string;
      isNew: boolean;
      contextDeviceHash: string | null;
    };
    expect(firstBody.isNew).toBe(true);
    expect(firstBody.deviceHash).toMatch(/^[a-f0-9]{64}$/);
    expect(firstBody.contextDeviceHash).toBe(firstBody.deviceHash);
    expect(first.headers.get("set-cookie")).toContain("HttpOnly");
    const cookieHeader = extractCookiePair(first, DEVICE_ID_COOKIE);

    const second = await app.request("/api/probe", {
      headers: { cookie: cookieHeader },
    });
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as {
      deviceHash: string;
      isNew: boolean;
      contextDeviceHash: string | null;
    };
    expect(secondBody.isNew).toBe(false);
    expect(secondBody.deviceHash).toBe(firstBody.deviceHash);
    expect(secondBody.contextDeviceHash).toBe(firstBody.deviceHash);
    expect(second.headers.get("set-cookie")).toBeNull();

    const forged = await app.request("/api/probe", {
      headers: { cookie: `${DEVICE_ID_COOKIE}=forged-value.invalid-sig` },
    });
    const forgedBody = (await forged.json()) as { deviceHash: string; isNew: boolean };
    expect(forgedBody.isNew).toBe(true);
    expect(forgedBody.deviceHash).not.toBe(firstBody.deviceHash);
    expect(forged.headers.get("set-cookie")).toContain(`${DEVICE_ID_COOKIE}=`);
  });

  it("preserves Set-Cookie headers returned by raw Response handlers such as Better Auth", async () => {
    const app = new Hono()
      .use("/api/*", deviceIdentityMiddleware())
      .post("/api/auth/mock-login", () => {
        const headers = new Headers({ "content-type": "application/json" });
        headers.append("set-cookie", "better-auth.session_token=session-abc; Path=/; HttpOnly");
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
      });

    const response = await app.request("/api/auth/mock-login", { method: "POST" });
    expect(response.status).toBe(200);
    const cookies = response.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith("better-auth.session_token=session-abc"))).toBe(true);
    expect(cookies.some((c) => c.startsWith(`${DEVICE_ID_COOKIE}=`))).toBe(true);
  });
});
