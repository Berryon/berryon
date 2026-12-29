import { linkSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyDesktopSettingsPatch,
  DEFAULT_DESKTOP_PORT,
  loadDesktopConfig,
  resolveDesktopDataDir,
  saveDesktopConfig,
} from "./config";

describe("desktop config", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads defaults and persists updated settings", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "berryon-cfg-"));
    dirs.push(dir);

    const initial = loadDesktopConfig(dir);
    expect(initial.preferredPort).toBe(DEFAULT_DESKTOP_PORT);
    expect(initial.allowLocalByokUrls).toBe(false);
    expect(resolveDesktopDataDir(dir, initial)).toBe(path.join(dir, "workspace-data"));

    const { next, restartRequired } = applyDesktopSettingsPatch(initial, {
      allowLocalByokUrls: true,
      proxyMode: "custom",
      customProxyUrl: "http://127.0.0.1:7890",
    });
    expect(restartRequired).toBe(true);
    saveDesktopConfig(dir, next);

    const reloaded = loadDesktopConfig(dir);
    expect(reloaded.allowLocalByokUrls).toBe(true);
    expect(reloaded.proxyMode).toBe("custom");
    expect(reloaded.customProxyUrl).toBe("http://127.0.0.1:7890");
  });
});

it("replaces the settings file atomically and refuses to discard a broken workspace path", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berryon-config-"));
  try {
    const file = path.join(dir, "desktop-config.json");
    const old = path.join(dir, "old");
    const config = loadDesktopConfig(dir);
    saveDesktopConfig(dir, { ...config, customDataDir: "/custom" });
    linkSync(file, old);
    saveDesktopConfig(dir, config);
    expect(readFileSync(old, "utf8")).toContain("/custom");
    writeFileSync(file, '{"customDataDir":"/custom"');
    expect(() => loadDesktopConfig(dir)).toThrow(/settings/);
    expect(readFileSync(file, "utf8")).toContain("/custom");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("keeps the account settings and drops corrupt ones without losing the rest", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berryon-config-account-"));
  try {
    const file = path.join(dir, "desktop-config.json");
    const account = {
      user: { id: "u", email: "u@example.com", name: null, image: null },
      lastCheckedAt: 1_750_000_000_000,
      highestTimeSeen: 1_750_000_100_000,
    };
    saveDesktopConfig(dir, {
      ...loadDesktopConfig(dir),
      aiSource: "cloud",
      aiSourcePrompted: true,
      account,
    });
    expect(loadDesktopConfig(dir)).toMatchObject({
      aiSource: "cloud",
      aiSourcePrompted: true,
      account,
    });
    for (const broken of [
      "account",
      { ...account, user: { id: 1 } },
      { ...account, lastCheckedAt: "yesterday" },
      { ...account, highestTimeSeen: 1e300 },
    ]) {
      writeFileSync(
        file,
        JSON.stringify({
          customDataDir: "/custom",
          aiSource: "other",
          aiSourcePrompted: "yes",
          account: broken,
        }),
      );
      const loaded = loadDesktopConfig(dir);
      expect(loaded.customDataDir).toBe("/custom");
      expect(loaded.aiSource).toBeUndefined();
      expect(loaded.aiSourcePrompted).toBe(false);
      expect(loaded.account).toBeUndefined();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
