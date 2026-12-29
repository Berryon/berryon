import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadOrCreateDesktopSecrets, type SafeStorageAdapter, unlockSecrets } from "./secrets";

describe("desktop secrets", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("encrypts and round-trips secrets via safeStorage", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "berryon-sec-"));
    dirs.push(dir);

    const mockSafeStorage: SafeStorageAdapter = {
      isEncryptionAvailable: () => true,
      getSelectedStorageBackend: () => "keychain",
      encryptString: (plain) => Buffer.from(`enc:${plain}`, "utf8"),
      decryptString: (buf) => buf.toString("utf8").replace(/^enc:/, ""),
    };

    const first = loadOrCreateDesktopSecrets(dir, mockSafeStorage);
    expect(first.betterAuthSecret.length).toBe(64);
    expect(first.byokEncryptionKey.length).toBe(64);
    expect(first.weakStorageWarning).toBe(false);

    const disk = readFileSync(path.join(dir, "desktop-secrets.json"), "utf8");
    expect(disk).not.toContain(first.betterAuthSecret);

    const second = loadOrCreateDesktopSecrets(dir, mockSafeStorage);
    expect(second.betterAuthSecret).toBe(first.betterAuthSecret);
    expect(second.byokEncryptionKey).toBe(first.byokEncryptionKey);
  });

  it("flags weakStorageWarning when Linux backend falls back to basic_text", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "berryon-sec-weak-"));
    dirs.push(dir);

    const weakStorage: SafeStorageAdapter = {
      isEncryptionAvailable: () => true,
      getSelectedStorageBackend: () => "basic_text",
      encryptString: (plain) => Buffer.from(plain, "utf8"),
      decryptString: (buf) => buf.toString("utf8"),
    };

    const secrets = loadOrCreateDesktopSecrets(dir, weakStorage);
    expect(secrets.weakStorageWarning).toBe(true);
  });

  it("upgrades plaintext secrets to encrypted when strong encryption becomes available", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "berryon-sec-upgrade-"));
    dirs.push(dir);

    const unavailableStorage: SafeStorageAdapter = {
      isEncryptionAvailable: () => false,
      encryptString: (plain) => Buffer.from(plain, "utf8"),
      decryptString: (buf) => buf.toString("utf8"),
    };
    const initial = loadOrCreateDesktopSecrets(dir, unavailableStorage);
    expect(initial.weakStorageWarning).toBe(true);

    const strongStorage: SafeStorageAdapter = {
      isEncryptionAvailable: () => true,
      getSelectedStorageBackend: () => "keychain",
      encryptString: (plain) => Buffer.from(`enc:${plain}`, "utf8"),
      decryptString: (buf) => buf.toString("utf8").replace(/^enc:/, ""),
    };
    const upgraded = loadOrCreateDesktopSecrets(dir, strongStorage);
    expect(upgraded.weakStorageWarning).toBe(false);
    expect(upgraded.betterAuthSecret).toBe(initial.betterAuthSecret);
    expect(upgraded.byokEncryptionKey).toBe(initial.byokEncryptionKey);

    const disk = readFileSync(path.join(dir, "desktop-secrets.json"), "utf8");
    expect(disk).toContain('"encrypted": true');
    expect(disk).not.toContain(initial.betterAuthSecret);
  });
});

it("keeps denied secrets on quit and retry and backs them up before explicit reset", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berryon-keys-"));
  try {
    let denied = false;
    const storage = {
      isEncryptionAvailable: () => true,
      encryptString: (s: string) => Buffer.from(s),
      decryptString: (b: Buffer) => {
        if (denied) throw new Error("denied");
        return b.toString();
      },
    };
    const original = loadOrCreateDesktopSecrets(dir, storage);
    denied = true;
    expect(await unlockSecrets(dir, storage, async () => "quit")).toBeNull();
    expect(
      await unlockSecrets(dir, storage, async () => {
        denied = false;
        return "retry";
      }),
    ).toEqual(original);
    denied = true;
    expect(await unlockSecrets(dir, storage, async () => "reset")).not.toEqual(original);
    expect(readdirSync(dir)).toHaveLength(2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
