import { Hono } from "hono";
import { expect, it, vi } from "vitest";
import { resetRateLimitStore } from "../../lib/rate-limit";
import { checkAIRateLimit } from "./helpers";

it("allows fifteen four-way groups and reports seconds until the oldest request expires", async () => {
  resetRateLimitStore();
  const clock = vi.spyOn(Date, "now").mockReturnValue(0);
  try {
    const app = new Hono().get("/", (c) => checkAIRateLimit(c, "group-user") ?? c.text("ok"));
    for (let i = 0; i < 60; i++) expect((await app.request("/")).status).toBe(200);
    clock.mockReturnValue(59_999);
    const rejected = await app.request("/");
    expect(rejected.status).toBe(429);
    expect(rejected.headers.get("Retry-After")).toBe("1");
    clock.mockReturnValue(60_000);
    expect((await app.request("/")).status).toBe(200);
  } finally {
    clock.mockRestore();
    resetRateLimitStore();
  }
});
