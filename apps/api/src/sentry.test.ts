import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  init: vi.fn(),
  pinoIntegration: vi.fn(() => ({ name: "Pino" })),
}));

vi.mock("@sentry/hono/node", () => mocks);

import { initSentry } from "./sentry";

describe("Sentry production logging", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SENTRY_DSN = "https://public@example.invalid/1";
  });

  afterEach(() => {
    Reflect.deleteProperty(process.env, "SENTRY_DSN");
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
        sendDefaultPii: false,
      }),
    );
  });
});
