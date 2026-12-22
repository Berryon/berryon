import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createCorsMiddleware } from "./cors";

describe("credentialed CORS origins", () => {
  it("uses the explicit list without trusting legacy origins or lookalikes", async () => {
    const app = new Hono()
      .use(
        "*",
        createCorsMiddleware({
          NODE_ENV: "production",
          FRONTEND_URL: "https://legacy.example",
          MARKETING_URL: "https://marketing.example",
          ALLOWED_ORIGINS: ["https://berryon.ai"],
        }),
      )
      .get("/", (c) => c.text("ok"));
    for (const origin of [
      "https://berryon.ai",
      "https://berryon.ai",
      "https://legacy.example",
      "https://marketing.example",
      "https://berryon.ai.attacker.example",
      "https://berryon.ai:8443",
      "http://berryon.ai",
      "https://berryon.ai/path",
      "https://berryon.ai@attacker.example",
      "null",
    ]) {
      for (const method of ["GET", "OPTIONS"]) {
        const response = await app.request("/", {
          method,
          headers: { Origin: origin, "Access-Control-Request-Method": "POST" },
        });
        const allowed = ["https://berryon.ai"].includes(origin);
        expect(response.headers.get("access-control-allow-origin"), origin).toBe(
          allowed ? origin : null,
        );
        if (allowed) expect(response.headers.get("access-control-allow-credentials")).toBe("true");
      }
    }
  });

  for (const NODE_ENV of ["production", "development"]) {
    it(`enforces the ${NODE_ENV} origin boundary`, async () => {
      const app = new Hono()
        .use(
          "*",
          createCorsMiddleware({
            NODE_ENV,
            FRONTEND_URL: "https://berryon.ai",
            MARKETING_URL: "https://berryon.ai",
          }),
        )
        .get("/", (c) => c.text("ok"));
      for (const origin of [
        "https://berryon.ai",
        "https://berryon.localhost",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://[::1]:3000",
        "https://localhost.attacker.example",
        "https://127.0.0.1.attacker.example",
        "https://berryon.ai.attacker.example",
        "https://notlocalhost",
        "null",
        "invalid",
        "https://localhost@attacker.example",
        "https://localhost/path",
      ]) {
        const allowed =
          NODE_ENV === "production"
            ? ["https://berryon.ai"].includes(origin)
            : [
                "https://berryon.localhost",
                "http://localhost:5173",
                "http://127.0.0.1:3000",
                "http://[::1]:3000",
              ].includes(origin);
        const response = await app.request("/", {
          method: "OPTIONS",
          headers: {
            Origin: origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
          },
        });
        expect(response.headers.get("access-control-allow-origin"), origin).toBe(
          allowed ? origin : null,
        );
        if (allowed) expect(response.headers.get("access-control-allow-credentials")).toBe("true");
      }
      expect((await app.request("/")).status).toBe(200);
    });
  }

  it("exposes ETag and preserves CORS headers on 200 and 304 conditional responses", async () => {
    const app = new Hono()
      .use(
        "*",
        createCorsMiddleware({
          NODE_ENV: "production",
          FRONTEND_URL: "https://berryon.ai",
          ALLOWED_ORIGINS: ["https://berryon.ai"],
        }),
      )
      .get("/resource", (c) => {
        const etag = 'W/"proj:1"';
        if (c.req.header("if-none-match") === etag) {
          return new Response(null, {
            status: 304,
            headers: {
              "Cache-Control": "private, no-cache",
              Vary: "Cookie",
              ETag: etag,
            },
          });
        }
        c.header("Cache-Control", "private, no-cache");
        c.header("Vary", "Cookie");
        c.header("ETag", etag);
        return c.json({ ok: true });
      });

    const first = await app.request("/resource", {
      headers: { Origin: "https://berryon.ai" },
    });
    expect(first.status).toBe(200);
    expect(first.headers.get("access-control-allow-origin")).toBe("https://berryon.ai");
    expect(first.headers.get("access-control-allow-credentials")).toBe("true");
    expect(first.headers.get("access-control-expose-headers")).toContain("ETag");
    expect(first.headers.get("etag")).toBe('W/"proj:1"');

    const second = await app.request("/resource", {
      headers: { Origin: "https://berryon.ai", "If-None-Match": 'W/"proj:1"' },
    });
    expect(second.status).toBe(304);
    expect(second.headers.get("access-control-allow-origin")).toBe("https://berryon.ai");
    expect(second.headers.get("access-control-allow-credentials")).toBe("true");
    expect(second.headers.get("access-control-expose-headers")).toContain("ETag");
    expect(second.headers.get("etag")).toBe('W/"proj:1"');
  });
});
