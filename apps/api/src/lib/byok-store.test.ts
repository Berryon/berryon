import { afterEach, describe, expect, it, vi } from "vitest";

const dbImportSpy = vi.fn(() => {
  throw new Error("Cloud mode must not load or query the database for BYOK overrides");
});

vi.mock("../db", () => ({
  get db() {
    return dbImportSpy();
  },
}));

import { getByokOverridesForUser } from "./byok-store";

describe("byok-store cloud-mode isolation", () => {
  const originalSelfHost = process.env.SELF_HOST_MODE;

  afterEach(() => {
    dbImportSpy.mockClear();
    if (originalSelfHost === undefined) {
      delete process.env.SELF_HOST_MODE;
    } else {
      process.env.SELF_HOST_MODE = originalSelfHost;
    }
  });

  it("returns undefined without touching user_byok_keys when SELF_HOST_MODE is disabled", async () => {
    process.env.SELF_HOST_MODE = "false";

    const result = await getByokOverridesForUser("cloud-user-1");

    expect(result).toBeUndefined();
    expect(dbImportSpy).not.toHaveBeenCalled();
  });
});
