import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { httpLogger } = vi.hoisted(() => ({
  httpLogger: {
    debug: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  },
}));

vi.mock("../lib/logger", () => ({
  appLogger: { child: () => httpLogger },
}));

import { requestLogging } from "./request-logging";

describe("request logging", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps routine successful probes and polling out of production info logs", async () => {
    const app = new Hono();
    app.use("*", requestLogging());
    app.get("/__health", (c) => c.text("ok"));
    app.post("/api/generation-tasks/status", (c) => c.json({ ok: true }));
    app.get("/api/user/me", (c) => c.json({ ok: true }));

    await app.request("/__health");
    await app.request("/api/generation-tasks/status", { method: "POST" });
    await app.request("/api/user/me");

    expect(httpLogger.debug).toHaveBeenCalledTimes(2);
    expect(httpLogger.info).toHaveBeenCalledTimes(1);
    expect(httpLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({ path: "/api/user/me", status: 200 }),
      "http request completed",
    );
  });
});
