import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const KEY_PREFIX_V1 = "v1";
const KEY_PREFIX_V2 = "v2";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const HKDF_SALT = Buffer.from("berryon-byok-v1", "utf8");
const HKDF_INFO = Buffer.from("aes-256-gcm", "utf8");

export interface ByokCryptoOptions {
  secret?: string;
  aad?: string;
}

function normalizeCryptoOptions(secretOrOptions?: string | ByokCryptoOptions): ByokCryptoOptions {
  if (typeof secretOrOptions === "string") {
    return { secret: secretOrOptions };
  }
  return secretOrOptions ?? {};
}

function resolveEncryptionSecret(explicitSecret?: string): string {
  const secret =
    explicitSecret?.trim() ||
    process.env.BYOK_ENCRYPTION_KEY?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error(
      "BYOK encryption secret is not configured (set BYOK_ENCRYPTION_KEY or BETTER_AUTH_SECRET)",
    );
  }
  return secret;
}

function deriveAesKey(secret: string): Buffer {
  const derived = hkdfSync("sha256", Buffer.from(secret, "utf8"), HKDF_SALT, HKDF_INFO, 32);
  return Buffer.from(derived);
}

/**
 * Encrypts a user-supplied API key using AES-256-GCM with a random 12-byte IV.
 * When `aad` is provided, emits `v2:<iv>:<tag>:<ciphertext>` bound to that AAD.
 */
export function encryptApiKey(
  plaintext: string,
  secretOrOptions?: string | ByokCryptoOptions,
): string {
  const trimmed = plaintext.trim();
  if (!trimmed) {
    throw new Error("Cannot encrypt an empty API key");
  }
  const { secret, aad } = normalizeCryptoOptions(secretOrOptions);
  const key = deriveAesKey(resolveEncryptionSecret(secret));
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  if (aad) {
    cipher.setAAD(Buffer.from(aad, "utf8"));
  }
  const ciphertext = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const prefix = aad ? KEY_PREFIX_V2 : KEY_PREFIX_V1;
  return `${prefix}:${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

/**
 * Decrypts an AES-256-GCM encrypted API key payload (`v1:<iv>:<tag>:<ciphertext>` or
 * AAD-bound `v2:<iv>:<tag>:<ciphertext>`).
 */
export function decryptApiKey(
  payload: string,
  secretOrOptions?: string | ByokCryptoOptions,
): string {
  const parts = payload.split(":");
  const prefix = parts[0];
  if (parts.length !== 4 || (prefix !== KEY_PREFIX_V1 && prefix !== KEY_PREFIX_V2)) {
    throw new Error("Invalid encrypted BYOK key format");
  }

  const [, ivB64, tagB64, ciphertextB64] = parts;
  if (!ivB64 || !tagB64 || !ciphertextB64) {
    throw new Error("Invalid encrypted BYOK key payload");
  }

  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES || ciphertext.length === 0) {
    throw new Error("Malformed encrypted BYOK key components");
  }

  const { secret, aad } = normalizeCryptoOptions(secretOrOptions);
  if (prefix === KEY_PREFIX_V2 && !aad) {
    throw new Error("AAD is required to decrypt v2 BYOK payload");
  }

  const key = deriveAesKey(resolveEncryptionSecret(secret));
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  if (prefix === KEY_PREFIX_V2 && aad) {
    decipher.setAAD(Buffer.from(aad, "utf8"));
  }
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

/** Masks an API key for safe display, revealing at most the trailing 4 characters. */
export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 4) return "••••";
  if (trimmed.length <= 8) return `••••${trimmed.slice(-2)}`;
  return `••••${trimmed.slice(-4)}`;
}
