import { afterEach, describe, expect, it, vi } from "vitest";
import * as database from "./db";
import app from "./index";

describe("health routes", () => {
  afterEach(() => vi.restoreAllMocks());

  it("keeps liveness independent from database and exposes readiness separately", async () => {
    const checkDatabaseHealth = vi
      .spyOn(database, "checkDatabaseHealth")
      .mockResolvedValue({ healthy: false });

    const healthResponse = await app.request("/__health");
    expect(healthResponse.status).toBe(200);
    await expect(healthResponse.json()).resolves.toEqual({ status: "ok" });
    expect(checkDatabaseHealth).not.toHaveBeenCalled();

    const readinessResponse = await app.request("/__ready");
    expect(readinessResponse.status).toBe(503);
    await expect(readinessResponse.json()).resolves.toEqual({ status: "degraded" });
    expect(checkDatabaseHealth).toHaveBeenCalledOnce();
  });
});
