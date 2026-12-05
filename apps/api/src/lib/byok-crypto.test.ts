import { afterEach, describe, expect, it, vi } from "vitest";
import { decryptApiKey, encryptApiKey, maskApiKey } from "./byok-crypto";

describe("byok-crypto", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("encrypts and decrypts an API key round-trip using BYOK_ENCRYPTION_KEY", () => {
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "custom-byok-secret-at-least-32-chars");
    const plaintext = "sk-deepseek-test-fake-00001234";
    const encrypted = encryptApiKey(plaintext);

    expect(encrypted).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptApiKey(encrypted)).toBe(plaintext);
  });

  it("encrypts and decrypts v2 payloads bound to AAD", () => {
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "custom-byok-secret-at-least-32-chars");
    const plaintext = "sk-ant-test-fake-0000-abcd";
    const encrypted = encryptApiKey(plaintext, { aad: "user-1:anthropic" });

    expect(encrypted).toMatch(/^v2:[^:]+:[^:]+:[^:]+$/);
    expect(decryptApiKey(encrypted, { aad: "user-1:anthropic" })).toBe(plaintext);
    expect(() => decryptApiKey(encrypted, { aad: "user-2:anthropic" })).toThrow();
    expect(() => decryptApiKey(encrypted, { aad: "user-1:deepseek" })).toThrow();
    expect(() => decryptApiKey(encrypted)).toThrow();
  });

  it("produces unique ciphertexts with random IVs for the same key", () => {
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "custom-byok-secret-at-least-32-chars");
    const first = encryptApiKey("sk-test-fake-same");
    const second = encryptApiKey("sk-test-fake-same");

    expect(first).not.toBe(second);
    expect(decryptApiKey(first)).toBe("sk-test-fake-same");
    expect(decryptApiKey(second)).toBe("sk-test-fake-same");
  });

  it("falls back to BETTER_AUTH_SECRET when BYOK_ENCRYPTION_KEY is unset", () => {
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "");
    vi.stubEnv("BETTER_AUTH_SECRET", "fallback-auth-secret-32-chars-minimum");
    const encrypted = encryptApiKey("sk-ant-test-fake-fallback");
    expect(decryptApiKey(encrypted)).toBe("sk-ant-test-fake-fallback");
  });

  it("rejects tampered ciphertext or wrong encryption secret", () => {
    const encrypted = encryptApiKey("sk-test-fake-value", "secret-one-32-characters-minimum");
    expect(() => decryptApiKey(encrypted, "secret-two-32-characters-minimum")).toThrow();

    const parts = encrypted.split(":");
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${Buffer.from("tampered").toString("base64")}`;
    expect(() => decryptApiKey(tampered, "secret-one-32-characters-minimum")).toThrow();
  });

  it("rejects malformed payloads and empty keys", () => {
    expect(() => encryptApiKey("   ", "secret-one-32-characters-minimum")).toThrow();
    expect(() => decryptApiKey("not-valid", "secret-one-32-characters-minimum")).toThrow();
    expect(() => decryptApiKey("v2:a:b:c", "secret-one-32-characters-minimum")).toThrow();
    expect(() => decryptApiKey("v3:a:b:c", "secret-one-32-characters-minimum")).toThrow();
  });

  it("masks API keys without exposing full secrets", () => {
    expect(maskApiKey("sk-ant-test-fake-0000-abcd")).toBe("••••abcd");
    expect(maskApiKey("sk-12345")).toBe("••••45");
    expect(maskApiKey("abcd")).toBe("••••");
    expect(maskApiKey("   ")).toBe("");
  });
});
