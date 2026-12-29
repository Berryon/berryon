import { expect, it, vi } from "vitest";
import { closeDatabase, db } from "../db";
import { runMigrations } from "../db/migrate";
import { pinRunRoute, resumeDesktopRun } from "./desktop-ai-routing";
import { desktopClient } from "./desktop-cloud-client";
import { desktopRoute, setDesktopCloudSession } from "./desktop-cloud-session";

it("pins resumed runs to the accepting account, even with a new default source", async () => {
  vi.stubEnv("DB_DRIVER", "pglite");
  vi.stubEnv("DESKTOP_MODE", "true");
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("STORAGE_DRIVER", "fs");
  vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:43117/media");
  vi.stubEnv("PGLITE_DATA_DIR", "");
  try {
    await runMigrations();
    setDesktopCloudSession({
      apiOrigin: "https://cloud.test",
      accountId: "a",
      token: "secret",
      aiSource: "cloud",
      appVersion: "1",
    });
    await db.transaction((tx) => pinRunRoute(tx, "agent-a"));
    setDesktopCloudSession(null);
    await db.transaction((tx) => pinRunRoute(tx, "flow"));
    setDesktopCloudSession({
      apiOrigin: "https://cloud.test",
      accountId: "b",
      token: "other",
      aiSource: "cloud",
      appVersion: "1",
    });
    await resumeDesktopRun("agent-a", async () => {
      expect(desktopRoute().accountId).toBe("a");
      expect(() => desktopClient()).toThrow("CLOUD_SIGN_IN_REQUIRED");
    });
    expect(await resumeDesktopRun("flow", async () => desktopRoute().aiSource)).toBe("byok");
    expect(await resumeDesktopRun("legacy", async () => desktopRoute().aiSource)).toBe("byok");
    expect(desktopRoute().accountId).toBe("b");
  } finally {
    setDesktopCloudSession(null);
    await closeDatabase();
    vi.unstubAllEnvs();
  }
});
