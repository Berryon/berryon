import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "../lib/security-policy-registry";
import { requestIntegrityMiddleware } from "./request-integrity";

describe("requestIntegrityMiddleware", () => {
  afterEach(() => {
    resetSecurityPolicyProvider();
  });

  it("passes requests through when no provider is registered", async () => {
    const app = new Hono();
    app.use("/api/*", requestIntegrityMiddleware());
    app.post("/api/ping", (c) => c.json({ ok: true }));

    const res = await app.request("/api/ping", { method: "POST" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("delegates request handling to the registered requestIntegrity provider", async () => {
    registerSecurityPolicyProvider({
      requestIntegrity: {
        handleRequest: async (c, next) => {
          if (c.req.header("x-allow") !== "yes") {
            return c.json({ blocked: true }, 403);
          }
          await next();
          return undefined;
        },
      },
    });

    const app = new Hono();
    app.use("/api/*", requestIntegrityMiddleware());
    app.post("/api/ping", (c) => c.json({ ok: true }));

    const blocked = await app.request("/api/ping", { method: "POST" });
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toEqual({ blocked: true });

    const allowed = await app.request("/api/ping", {
      method: "POST",
      headers: { "x-allow": "yes" },
    });
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({ ok: true });
  });
});
