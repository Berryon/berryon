import { describe, expect, it } from "vitest";
import {
  byokSettingsResponseSchema,
  createUpdateByokSettingsSchema,
  isSafeExternalByokUrl,
} from "./byok";

describe("byok loopback url schema", () => {
  it("allows loopback http endpoints only when allowHttp and allowLoopback are enabled", () => {
    const strictSchema = createUpdateByokSettingsSchema();
    expect(strictSchema.safeParse({ openaiBaseUrl: "http://127.0.0.1:11434/v1" }).success).toBe(
      false,
    );
    expect(strictSchema.safeParse({ openaiBaseUrl: "http://localhost:1234/v1" }).success).toBe(
      false,
    );

    const desktopSchema = createUpdateByokSettingsSchema({
      allowHttp: true,
      allowLoopback: true,
    });
    expect(desktopSchema.safeParse({ openaiBaseUrl: "http://127.0.0.1:11434/v1" }).success).toBe(
      true,
    );
    expect(desktopSchema.safeParse({ openaiBaseUrl: "http://localhost:1234/v1" }).success).toBe(
      true,
    );
    expect(desktopSchema.safeParse({ openaiBaseUrl: "http://[::1]:11434/v1" }).success).toBe(true);
    expect(desktopSchema.safeParse({ openaiBaseUrl: "http://192.168.1.10:11434/v1" }).success).toBe(
      false,
    );
    expect(
      desktopSchema.safeParse({ openaiBaseUrl: "http://169.254.169.254/latest/meta-data" }).success,
    ).toBe(false);
    expect(desktopSchema.safeParse({ openaiBaseUrl: "http://api.openai.com/v1" }).success).toBe(
      false,
    );
    expect(
      isSafeExternalByokUrl("http://api.openai.com/v1", { allowHttp: true, allowLoopback: false }),
    ).toBe(false);
    expect(
      isSafeExternalByokUrl("http://127.0.0.1:11434/v1", { allowHttp: true, allowLoopback: false }),
    ).toBe(false);
    expect(
      isSafeExternalByokUrl("https://api.openai.com/v1", { allowHttp: true, allowLoopback: true }),
    ).toBe(true);
  });
});

it("requires a provider map restricted to media keys", () => {
  const response = { selfHostMode: true, byokEnabled: true, storageMode: "fs", providers: [] };
  expect(byokSettingsResponseSchema.safeParse(response).success).toBe(false);
  expect(
    byokSettingsResponseSchema.safeParse({
      ...response,
      mediaModelProviders: { demo: ["apimart", "fal"] },
    }).success,
  ).toBe(true);
  expect(
    byokSettingsResponseSchema.safeParse({ ...response, mediaModelProviders: { demo: ["openai"] } })
      .success,
  ).toBe(false);
});
