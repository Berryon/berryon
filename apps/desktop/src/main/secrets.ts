import crypto from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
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

interface StoredCredentialFile {
  version: 1;
  encrypted: boolean;
  credential: string;
}

export interface AccountCredential {
  token: string;
  accountId: string;
}

const SECRETS_FILENAME = "desktop-secrets.json";
const CREDENTIAL_FILENAME = "desktop-account.json";

function generateSecret(): string {
  return crypto.randomBytes(32).toString("hex");
}

function writeSecretsAtomically(
  filePath: string,
  payload: StoredSecretsFile | StoredCredentialFile,
): void {
  const tmpPath = `${filePath}.tmp-${crypto.randomUUID()}`;
  try {
    writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, {
      mode: 0o600,
      flush: true,
      flag: "wx",
    });
    renameSync(tmpPath, filePath);
  } finally {
    rmSync(tmpPath, { force: true });
  }
}

function isStrongStorage(storage: SafeStorageAdapter): boolean {
  return storage.isEncryptionAvailable() && storage.getSelectedStorageBackend?.() !== "basic_text";
}

export function loadOrCreateDesktopSecrets(
  configDir: string,
  safeStorage: SafeStorageAdapter,
  reset = false,
): DesktopSecrets {
  mkdirSync(configDir, { recursive: true });
  const filePath = path.join(configDir, SECRETS_FILENAME);
  const strongEncryption = isStrongStorage(safeStorage);

  if (!reset && existsSync(filePath)) {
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

export async function unlockSecrets(
  configDir: string,
  storage: SafeStorageAdapter,
  choose: () => Promise<"retry" | "quit" | "reset">,
) {
  for (;;) {
    try {
      return loadOrCreateDesktopSecrets(configDir, storage);
    } catch (error) {
      const file = path.join(configDir, SECRETS_FILENAME);
      if (!existsSync(file)) throw error;
      const action = await choose();
      if (action === "quit") return null;
      if (action === "reset") {
        copyFileSync(file, `${file}.saved-${crypto.randomUUID()}`);
        return loadOrCreateDesktopSecrets(configDir, storage, true);
      }
    }
  }
}

export function saveAccountCredential(
  configDir: string,
  storage: SafeStorageAdapter,
  credential: AccountCredential,
): void {
  const plain = JSON.stringify(credential);
  const encrypted = storage.isEncryptionAvailable();
  writeSecretsAtomically(path.join(configDir, CREDENTIAL_FILENAME), {
    version: 1,
    encrypted,
    credential: encrypted ? storage.encryptString(plain).toString("base64") : plain,
  });
}

export function loadAccountCredential(
  configDir: string,
  storage: SafeStorageAdapter,
): AccountCredential | null {
  const file = path.join(configDir, CREDENTIAL_FILENAME);
  if (!existsSync(file)) return null;
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as StoredCredentialFile;
    const plain = raw.encrypted
      ? storage.decryptString(Buffer.from(raw.credential, "base64"))
      : raw.credential;
    const { token, accountId } = JSON.parse(plain) as Partial<AccountCredential>;
    if (typeof token !== "string" || !token || typeof accountId !== "string" || !accountId)
      throw new Error("Invalid credential");
    if (!raw.encrypted && isStrongStorage(storage))
      saveAccountCredential(configDir, storage, { token, accountId });
    return { token, accountId };
  } catch {
    console.error("Berryon could not read the saved account. Sign in again.");
    return null;
  }
}

export function clearAccountCredential(configDir: string): void {
  rmSync(path.join(configDir, CREDENTIAL_FILENAME), { force: true });
}
