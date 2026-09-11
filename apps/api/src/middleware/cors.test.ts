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
          ALLOWED_ORIGINS: ["https://berryon.art", "https://berryon.ai"],
        }),
      )
      .get("/", (c) => c.text("ok"));
    for (const origin of [
      "https://berryon.art",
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
        const allowed = ["https://berryon.art", "https://berryon.ai"].includes(origin);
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
            FRONTEND_URL: "https://berryon.art",
            MARKETING_URL: "https://app.berryon.art",
          }),
        )
        .get("/", (c) => c.text("ok"));
      for (const origin of [
        "https://berryon.art",
        "https://app.berryon.art",
        "https://berryon.localhost",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://[::1]:3000",
        "https://localhost.attacker.example",
        "https://127.0.0.1.attacker.example",
        "https://berryon.art.attacker.example",
        "https://notlocalhost",
        "null",
        "invalid",
        "https://localhost@attacker.example",
        "https://localhost/path",
      ]) {
        const allowed =
          NODE_ENV === "production"
            ? ["https://berryon.art", "https://app.berryon.art"].includes(origin)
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
});
