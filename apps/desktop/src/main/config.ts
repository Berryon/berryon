import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DesktopConfig, DesktopSettingsPatch, WindowBounds } from "../shared/types";

export const DEFAULT_DESKTOP_PORT = 43117;

const CONFIG_FILENAME = "desktop-config.json";

export function defaultDesktopConfig(): DesktopConfig {
  return {
    preferredPort: DEFAULT_DESKTOP_PORT,
    allowLocalByokUrls: false,
    proxyMode: "system",
  };
}

function isValidPort(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1024 && value <= 65535;
}

function sanitizeBounds(value: unknown): WindowBounds | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  if (typeof raw.width !== "number" || typeof raw.height !== "number") return undefined;
  if (raw.width < 640 || raw.height < 480) return undefined;
  return {
    width: Math.round(raw.width),
    height: Math.round(raw.height),
    ...(typeof raw.x === "number" ? { x: Math.round(raw.x) } : {}),
    ...(typeof raw.y === "number" ? { y: Math.round(raw.y) } : {}),
  };
}

export function loadDesktopConfig(configDir: string): DesktopConfig {
  const filePath = path.join(configDir, CONFIG_FILENAME);
  const defaults = defaultDesktopConfig();
  if (!existsSync(filePath)) return defaults;

  try {
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
    const proxyMode =
      parsed.proxyMode === "direct" || parsed.proxyMode === "custom" ? parsed.proxyMode : "system";
    return {
      preferredPort: isValidPort(parsed.preferredPort)
        ? parsed.preferredPort
        : defaults.preferredPort,
      ...(typeof parsed.customDataDir === "string" && parsed.customDataDir.trim()
        ? { customDataDir: parsed.customDataDir.trim() }
        : {}),
      allowLocalByokUrls: parsed.allowLocalByokUrls === true,
      proxyMode,
      ...(typeof parsed.customProxyUrl === "string" && parsed.customProxyUrl.trim()
        ? { customProxyUrl: parsed.customProxyUrl.trim() }
        : {}),
      windowBounds: sanitizeBounds(parsed.windowBounds),
    };
  } catch {
    return defaults;
  }
}

export function saveDesktopConfig(configDir: string, config: DesktopConfig): void {
  mkdirSync(configDir, { recursive: true });
  const filePath = path.join(configDir, CONFIG_FILENAME);
  writeFileSync(filePath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

export function applyDesktopSettingsPatch(
  current: DesktopConfig,
  patch: DesktopSettingsPatch,
): { next: DesktopConfig; restartRequired: boolean } {
  const next: DesktopConfig = { ...current };
  let restartRequired = false;

  if (
    patch.allowLocalByokUrls !== undefined &&
    patch.allowLocalByokUrls !== current.allowLocalByokUrls
  ) {
    next.allowLocalByokUrls = patch.allowLocalByokUrls;
    restartRequired = true;
  }
  if (patch.proxyMode !== undefined && patch.proxyMode !== current.proxyMode) {
    next.proxyMode = patch.proxyMode;
    restartRequired = true;
  }
  if (patch.customProxyUrl !== undefined && patch.customProxyUrl !== current.customProxyUrl) {
    next.customProxyUrl = patch.customProxyUrl.trim() || undefined;
    restartRequired = true;
  }
  if (patch.customDataDir !== undefined && patch.customDataDir !== current.customDataDir) {
    next.customDataDir = patch.customDataDir.trim() || undefined;
    restartRequired = true;
  }

  return { next, restartRequired };
}

export function resolveDesktopDataDir(configDir: string, config: DesktopConfig): string {
  if (config.customDataDir) {
    return path.resolve(config.customDataDir);
  }
  return path.join(configDir, "workspace-data");
}
