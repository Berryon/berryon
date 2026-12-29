import { afterEach, expect, it, vi } from "vitest";
import {
  desktopAiStatus,
  desktopRoute,
  getDesktopCloudSession,
  isAiSourceUnchosen,
  isDesktopCloud,
  keyRequiredCode,
  onDesktopCloudSessionChange,
  providerKeysBlocked,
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

it("tells an unchosen source apart from a build without an account", () => {
  vi.stubEnv("DESKTOP_MODE", "true");
  expect(isAiSourceUnchosen()).toBe(false);
  setDesktopCloudSession({ ...session, token: null, accountId: null, aiSource: null });
  expect(isAiSourceUnchosen()).toBe(true);
  expect(providerKeysBlocked()).toBe(true);
  expect(withDesktopRoute({ aiSource: "byok", accountId: null }, isAiSourceUnchosen)).toBe(false);
  setDesktopCloudSession({ ...session, aiSource: "byok" });
  expect(isAiSourceUnchosen()).toBe(false);
  expect(providerKeysBlocked()).toBe(false);
  setDesktopCloudSession(session);
  expect(providerKeysBlocked()).toBe(true);
});
