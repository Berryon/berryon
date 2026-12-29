import { afterEach, expect, it, vi } from "vitest";
import {
  desktopAiStatus,
  desktopRoute,
  getDesktopCloudSession,
  isDesktopCloud,
  keyRequiredCode,
  onDesktopCloudSessionChange,
  setDesktopCloudSession,
  withDesktopRoute,
} from "./desktop-cloud-session";

const session = {
  apiOrigin: "https://example.test",
  token: "secret",
  accountId: "a",
  aiSource: "cloud" as const,
  appVersion: "1",
};
afterEach(() => {
  setDesktopCloudSession(null);
  vi.unstubAllEnvs();
});
it("exports only the choice and readiness to the renderer", async () => {
  vi.stubEnv("DESKTOP_MODE", "true");
  const listener = vi.fn();
  const off = onDesktopCloudSessionChange(listener);
  setDesktopCloudSession(session);
  expect(desktopAiStatus()).toEqual({ aiSource: "cloud", billingEnabled: true, cloudReady: true });
  await withDesktopRoute(desktopRoute(), async () => {
    setDesktopCloudSession(null);
    expect(isDesktopCloud()).toBe(true);
    expect(getDesktopCloudSession()).toBeNull();
  });
  off();
  expect(keyRequiredCode("MEDIA_KEY_REQUIRED")).toBe("AI_SOURCE_REQUIRED");
  setDesktopCloudSession({ ...session, aiSource: "byok" });
  expect(keyRequiredCode("MEDIA_KEY_REQUIRED")).toBe("MEDIA_KEY_REQUIRED");
  expect(listener).toHaveBeenCalledTimes(2);
});
it("cannot enable the desktop client on a hosted or Docker server", () => {
  vi.stubEnv("DESKTOP_MODE", "false");
  setDesktopCloudSession(session);
  expect(isDesktopCloud()).toBe(false);
  expect(keyRequiredCode("LLM_KEY_REQUIRED")).toBe("LLM_KEY_REQUIRED");
});
