import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import {
  createDesktopSecurityMiddleware,
  DESKTOP_TOKEN_HEADER,
  isLocalByokUrlsAllowed,
  isLoopbackHostHeader,
} from "./desktop-security";

describe("desktop-security", () => {
  it("validates loopback host headers", () => {
    expect(isLoopbackHostHeader("127.0.0.1:43117")).toBe(true);
    expect(isLoopbackHostHeader("localhost:43117")).toBe(true);
    expect(isLoopbackHostHeader("[::1]:43117")).toBe(true);
    expect(isLoopbackHostHeader("evil.example.com")).toBe(false);
    expect(isLoopbackHostHeader(undefined)).toBe(false);
  });

  it("checks local BYOK flag only in desktop mode", () => {
    expect(isLocalByokUrlsAllowed({ DESKTOP_MODE: "false", ALLOW_LOCAL_BYOK_URLS: "true" })).toBe(
      false,
    );
    expect(isLocalByokUrlsAllowed({ DESKTOP_MODE: "true", ALLOW_LOCAL_BYOK_URLS: "false" })).toBe(
      false,
    );
    expect(isLocalByokUrlsAllowed({ DESKTOP_MODE: "true", ALLOW_LOCAL_BYOK_URLS: "true" })).toBe(
      true,
    );
    expect(isLocalByokUrlsAllowed({ DESKTOP_MODE: "1", ALLOW_LOCAL_BYOK_URLS: "1" })).toBe(true);
  });

  it("fails closed in desktop mode when DESKTOP_AUTH_TOKEN is missing or too short", async () => {
    const missingApp = new Hono();
    missingApp.use("*", createDesktopSecurityMiddleware({ DESKTOP_MODE: "true" }));
    missingApp.get("/api/ping", (c) => c.json({ ok: true }));
    expect((await missingApp.request("http://127.0.0.1:43117/api/ping")).status).toBe(403);

    const shortApp = new Hono();
    shortApp.use(
      "*",
      createDesktopSecurityMiddleware({ DESKTOP_MODE: "true", DESKTOP_AUTH_TOKEN: "short" }),
    );
    shortApp.get("/api/ping", (c) => c.json({ ok: true }));
    expect((await shortApp.request("http://127.0.0.1:43117/api/ping")).status).toBe(403);

    const webApp = new Hono();
    webApp.use("*", createDesktopSecurityMiddleware({ DESKTOP_MODE: "false" }));
    webApp.get("/api/ping", (c) => c.json({ ok: true }));
    expect((await webApp.request("http://127.0.0.1:43117/api/ping")).status).toBe(200);
  });

  it("blocks missing/wrong tokens and non-loopback hosts when DESKTOP_AUTH_TOKEN is set", async () => {
    const app = new Hono();
    app.use(
      "*",
      createDesktopSecurityMiddleware({
        DESKTOP_MODE: "true",
        DESKTOP_AUTH_TOKEN: "secret-token-xyz-123456",
      }),
    );
    app.get("/api/ping", (c) => c.json({ ok: true }));

    const noToken = await app.request("http://127.0.0.1:43117/api/ping", {
      headers: { host: "127.0.0.1:43117" },
    });
    expect(noToken.status).toBe(403);

    const wrongHost = await app.request("http://evil.com/api/ping", {
      headers: { host: "evil.com", [DESKTOP_TOKEN_HEADER]: "secret-token-xyz-123456" },
    });
    expect(wrongHost.status).toBe(403);

    const valid = await app.request("http://127.0.0.1:43117/api/ping", {
      headers: { host: "127.0.0.1:43117", [DESKTOP_TOKEN_HEADER]: "secret-token-xyz-123456" },
    });
    expect(valid.status).toBe(200);
  });
});
