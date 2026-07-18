import { describe, expect, it } from "vitest";
import { validateWorkerEnv } from "./env";

const baseEnv = {
  DATABASE_URL: "postgresql://localhost:5434/berryon_test",
  NODE_ENV: "test",
};

describe("worker environment", () => {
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
