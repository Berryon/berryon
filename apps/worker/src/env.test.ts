import { describe, expect, it } from "vitest";
import { validateWorkerEnv } from "./env";

const baseEnv = {
  DATABASE_URL: "postgresql://localhost:5434/berryon_test",
  NODE_ENV: "test",
};

describe("worker environment", () => {
  it("keeps both legacy polling responsibilities enabled by default", () => {
    expect(validateWorkerEnv(baseEnv)).toMatchObject({
      LEGACY_GENERATION_CLAIMS_ENABLED: true,
      LEGACY_PAYMENT_NOTIFICATIONS_ENABLED: true,
    });
  });

  it("parses independent rollback-window polling controls", () => {
    expect(
      validateWorkerEnv({
        ...baseEnv,
        LEGACY_GENERATION_CLAIMS_ENABLED: "false",
        LEGACY_PAYMENT_NOTIFICATIONS_ENABLED: "false",
      }),
    ).toMatchObject({
      LEGACY_GENERATION_CLAIMS_ENABLED: false,
      LEGACY_PAYMENT_NOTIFICATIONS_ENABLED: false,
    });
  });

  it("passes provider-specific concurrency limits through to the API worker", () => {
    expect(
      validateWorkerEnv({
        ...baseEnv,
        FAL_PROVIDER_CONCURRENCY: "10",
        APIMART_PROVIDER_CONCURRENCY: "500",
      }),
    ).toMatchObject({
      FAL_PROVIDER_CONCURRENCY: "10",
      APIMART_PROVIDER_CONCURRENCY: "500",
    });
  });

  it("accepts a partial Feishu pair without aborting generation-worker startup", () => {
    expect(
      validateWorkerEnv({
        ...baseEnv,
        FEISHU_PAYMENT_WEBHOOK_URL: "https://open.feishu.cn/open-apis/bot/v2/hook/private-hook",
      }),
    ).toMatchObject({
      FEISHU_PAYMENT_WEBHOOK_URL: "https://open.feishu.cn/open-apis/bot/v2/hook/private-hook",
    });
  });

  it("passes both Feishu variables through to the API worker", () => {
    expect(
      validateWorkerEnv({
        ...baseEnv,
        FEISHU_PAYMENT_WEBHOOK_URL: "https://open.feishu.cn/open-apis/bot/v2/hook/private-hook",
        FEISHU_PAYMENT_WEBHOOK_SECRET: "private-secret",
      }),
    ).toMatchObject({
      FEISHU_PAYMENT_WEBHOOK_SECRET: "private-secret",
    });
  });
});
