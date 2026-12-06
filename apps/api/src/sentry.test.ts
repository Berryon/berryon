import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  init: vi.fn(),
  pinoIntegration: vi.fn(() => ({ name: "Pino" })),
}));

vi.mock("@sentry/hono/node", () => mocks);

import { initSentry, resolveSentryRelease } from "./sentry";

const RELEASE_ENV_KEYS = [
  "SENTRY_DSN",
  "SENTRY_RELEASE",
  "ZEABUR_GIT_COMMIT_SHA",
  "RAILWAY_GIT_COMMIT_SHA",
  "GITHUB_SHA",
] as const;

describe("Sentry production logging", () => {
  const savedEnv = new Map<string, string | undefined>();

  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of RELEASE_ENV_KEYS) {
      savedEnv.set(key, process.env[key]);
      Reflect.deleteProperty(process.env, key);
    }
    process.env.SENTRY_DSN = "https://public@example.invalid/1";
  });

  afterEach(() => {
    for (const key of RELEASE_ENV_KEYS) {
      const value = savedEnv.get(key);
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = value;
    }
  });

  it("persists warning and error Pino logs without enabling info-log noise", () => {
    initSentry();

    expect(mocks.pinoIntegration).toHaveBeenCalledWith({
      log: { levels: ["warn", "error", "fatal"] },
    });
    expect(mocks.init).toHaveBeenCalledWith(
      expect.objectContaining({
        enableLogs: true,
        integrations: [{ name: "Pino" }],
        release: undefined,
        sendDefaultPii: false,
      }),
    );
  });

  it("resolves release with SENTRY_RELEASE > ZEABUR_GIT_COMMIT_SHA > RAILWAY_GIT_COMMIT_SHA > GITHUB_SHA priority", () => {
    expect(
      resolveSentryRelease({
        SENTRY_RELEASE: "  rel-explicit  ",
        ZEABUR_GIT_COMMIT_SHA: "zeabur-sha",
        RAILWAY_GIT_COMMIT_SHA: "railway-sha",
        GITHUB_SHA: "github-sha",
      }),
    ).toBe("rel-explicit");

    expect(
      resolveSentryRelease({
        SENTRY_RELEASE: "   ",
        ZEABUR_GIT_COMMIT_SHA: "zeabur-sha",
        RAILWAY_GIT_COMMIT_SHA: "railway-sha",
        GITHUB_SHA: "github-sha",
      }),
    ).toBe("zeabur-sha");

    expect(
      resolveSentryRelease({
        SENTRY_RELEASE: "",
        RAILWAY_GIT_COMMIT_SHA: "railway-sha",
        GITHUB_SHA: "github-sha",
      }),
    ).toBe("railway-sha");

    expect(
      resolveSentryRelease({
        SENTRY_RELEASE: "",
        ZEABUR_GIT_COMMIT_SHA: "  ",
        GITHUB_SHA: " github-sha ",
      }),
    ).toBe("github-sha");

    expect(
      resolveSentryRelease({
        SENTRY_RELEASE: " ",
        ZEABUR_GIT_COMMIT_SHA: "",
        RAILWAY_GIT_COMMIT_SHA: "",
        GITHUB_SHA: "",
      }),
    ).toBeUndefined();
  });

  it("passes resolved fallback release to Sentry.init when SENTRY_RELEASE is empty", () => {
    process.env.SENTRY_RELEASE = "";
    process.env.ZEABUR_GIT_COMMIT_SHA = "deadbeef1234";

    initSentry();

    expect(mocks.init).toHaveBeenCalledWith(
      expect.objectContaining({
        release: "deadbeef1234",
      }),
    );
  });
});
