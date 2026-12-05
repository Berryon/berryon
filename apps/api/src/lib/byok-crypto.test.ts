import { afterEach, describe, expect, it, vi } from "vitest";
import { decryptApiKey, encryptApiKey, maskApiKey } from "./byok-crypto";

describe("byok-crypto", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("encrypts and decrypts an API key round-trip using BYOK_ENCRYPTION_KEY", () => {
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "custom-byok-secret-at-least-32-chars");
    const plaintext = "sk-deepseek-1234567890abcdef";
    const encrypted = encryptApiKey(plaintext);

    expect(encrypted).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptApiKey(encrypted)).toBe(plaintext);
  });

  it("produces unique ciphertexts with random IVs for the same key", () => {
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "custom-byok-secret-at-least-32-chars");
    const first = encryptApiKey("sk-same-key-value");
    const second = encryptApiKey("sk-same-key-value");

    expect(first).not.toBe(second);
    expect(decryptApiKey(first)).toBe("sk-same-key-value");
    expect(decryptApiKey(second)).toBe("sk-same-key-value");
  });

  it("falls back to BETTER_AUTH_SECRET when BYOK_ENCRYPTION_KEY is unset", () => {
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "");
    vi.stubEnv("BETTER_AUTH_SECRET", "fallback-auth-secret-32-chars-minimum");
    const encrypted = encryptApiKey("sk-ant-api03-fallback-test");
    expect(decryptApiKey(encrypted)).toBe("sk-ant-api03-fallback-test");
  });

  it("rejects tampered ciphertext or wrong encryption secret", () => {
    const encrypted = encryptApiKey("sk-secret-value", "secret-one-32-characters-minimum");
    expect(() => decryptApiKey(encrypted, "secret-two-32-characters-minimum")).toThrow();

    const parts = encrypted.split(":");
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${Buffer.from("tampered").toString("base64")}`;
    expect(() => decryptApiKey(tampered, "secret-one-32-characters-minimum")).toThrow();
  });

  it("rejects malformed payloads and empty keys", () => {
    expect(() => encryptApiKey("   ", "secret-one-32-characters-minimum")).toThrow();
    expect(() => decryptApiKey("not-valid", "secret-one-32-characters-minimum")).toThrow();
    expect(() => decryptApiKey("v2:a:b:c", "secret-one-32-characters-minimum")).toThrow();
  });

  it("masks API keys without exposing full secrets", () => {
    expect(maskApiKey("sk-ant-api03-1234567890abcd")).toBe("••••abcd");
    expect(maskApiKey("sk-12345")).toBe("••••45");
    expect(maskApiKey("abcd")).toBe("••••");
    expect(maskApiKey("   ")).toBe("");
  });
});
