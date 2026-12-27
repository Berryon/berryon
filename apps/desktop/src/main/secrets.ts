import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface SafeStorageAdapter {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
  getSelectedStorageBackend?: () => string;
}

export interface DesktopSecrets {
  betterAuthSecret: string;
  byokEncryptionKey: string;
  weakStorageWarning: boolean;
}

interface StoredSecretsFile {
  version: 1;
  encrypted: boolean;
  betterAuthSecret: string;
  byokEncryptionKey: string;
}

const SECRETS_FILENAME = "desktop-secrets.json";

function generateSecret(): string {
  return crypto.randomBytes(32).toString("hex");
}

function writeSecretsAtomically(filePath: string, payload: StoredSecretsFile): void {
  const tmpPath = `${filePath}.tmp-${crypto.randomUUID()}`;
  writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmpPath, filePath);
}

export function loadOrCreateDesktopSecrets(
  configDir: string,
  safeStorage: SafeStorageAdapter,
): DesktopSecrets {
  mkdirSync(configDir, { recursive: true });
  const filePath = path.join(configDir, SECRETS_FILENAME);
  const backend = safeStorage.getSelectedStorageBackend?.();
  const strongEncryption = safeStorage.isEncryptionAvailable() && backend !== "basic_text";

  if (existsSync(filePath)) {
    const raw = JSON.parse(readFileSync(filePath, "utf8")) as StoredSecretsFile;
    if (
      raw.version !== 1 ||
      typeof raw.encrypted !== "boolean" ||
      typeof raw.betterAuthSecret !== "string" ||
      typeof raw.byokEncryptionKey !== "string"
    ) {
      throw new Error(
        `Invalid desktop secrets file at ${filePath}. Restore it from backup or remove it to reinitialize.`,
      );
    }
    if (raw.encrypted) {
      return {
        betterAuthSecret: safeStorage.decryptString(Buffer.from(raw.betterAuthSecret, "base64")),
        byokEncryptionKey: safeStorage.decryptString(Buffer.from(raw.byokEncryptionKey, "base64")),
        weakStorageWarning: !strongEncryption,
      };
    }
    if (strongEncryption) {
      writeSecretsAtomically(filePath, {
        version: 1,
        encrypted: true,
        betterAuthSecret: safeStorage.encryptString(raw.betterAuthSecret).toString("base64"),
        byokEncryptionKey: safeStorage.encryptString(raw.byokEncryptionKey).toString("base64"),
      });
      return {
        betterAuthSecret: raw.betterAuthSecret,
        byokEncryptionKey: raw.byokEncryptionKey,
        weakStorageWarning: false,
      };
    }
    return {
      betterAuthSecret: raw.betterAuthSecret,
      byokEncryptionKey: raw.byokEncryptionKey,
      weakStorageWarning: true,
    };
  }

  const betterAuthSecret = generateSecret();
  const byokEncryptionKey = generateSecret();
  const canEncrypt = safeStorage.isEncryptionAvailable();

  const payload: StoredSecretsFile = canEncrypt
    ? {
        version: 1,
        encrypted: true,
        betterAuthSecret: safeStorage.encryptString(betterAuthSecret).toString("base64"),
        byokEncryptionKey: safeStorage.encryptString(byokEncryptionKey).toString("base64"),
      }
    : {
        version: 1,
        encrypted: false,
        betterAuthSecret,
        byokEncryptionKey,
      };

  writeSecretsAtomically(filePath, payload);

  return {
    betterAuthSecret,
    byokEncryptionKey,
    weakStorageWarning: !strongEncryption,
  };
}
