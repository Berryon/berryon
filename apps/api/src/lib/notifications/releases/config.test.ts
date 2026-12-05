import { describe, expect, it } from "vitest";
import { resolveReleaseNotificationConfig } from "./config";

describe("release notification config", () => {
  it("stays disabled when both variables are missing", () => {
    expect(resolveReleaseNotificationConfig({})).toEqual({
      enabled: false,
      reason: "missing",
    });
  });

  it("rejects partial configuration without breaking API startup", () => {
    expect(
      resolveReleaseNotificationConfig({
        FEISHU_BETA_RELEASE_WEBHOOK_URL: "https://open.feishu.cn/open-apis/bot/v2/hook/beta-hook",
      }),
    ).toEqual({
      enabled: false,
      reason: "incomplete",
    });
  });

  it("returns trimmed credentials when both variables exist", () => {
    expect(
      resolveReleaseNotificationConfig({
        FEISHU_BETA_RELEASE_WEBHOOK_URL: " https://open.feishu.cn/open-apis/bot/v2/hook/beta-hook ",
        FEISHU_BETA_RELEASE_WEBHOOK_SECRET: " signing-secret ",
      }),
    ).toEqual({
      enabled: true,
      webhookUrl: "https://open.feishu.cn/open-apis/bot/v2/hook/beta-hook",
      secret: "signing-secret",
    });
  });
});
