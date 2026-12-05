import { describe, expect, it } from "vitest";
import { validateWorkerEnv } from "./env";

const baseEnv = {
  DATABASE_URL: "postgresql://localhost:5434/berryon_test",
  NODE_ENV: "test",
};

describe("worker environment", () => {
  it("keeps legacy generation claims enabled by default", () => {
    expect(validateWorkerEnv(baseEnv)).toMatchObject({
      LEGACY_GENERATION_CLAIMS_ENABLED: true,
    });
  });

  it("parses the generation rollback control", () => {
    expect(
      validateWorkerEnv({ ...baseEnv, LEGACY_GENERATION_CLAIMS_ENABLED: "false" }),
    ).toMatchObject({ LEGACY_GENERATION_CLAIMS_ENABLED: false });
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
});
