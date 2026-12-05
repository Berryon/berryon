import { describe, expect, it } from "vitest";
import app from "./index";

describe("debug sentry route", () => {
  it("throws a test error through the global error handler", async () => {
    const res = await app.request("/debug-sentry");

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toMatchObject({
      success: false,
      error: {
        message: "My first Sentry error!",
        code: "INTERNAL_ERROR",
      },
    });
  });
});
