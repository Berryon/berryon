import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type {
  DesktopAccountCache,
  DesktopAccountUser,
  DesktopConfig,
  DesktopSettingsPatch,
  WindowBounds,
} from "../shared/types";

export const DEFAULT_DESKTOP_PORT = 43117;

const CONFIG_FILENAME = "desktop-config.json";
const MAX_TIMESTAMP = Date.UTC(2100, 0);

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

export function parseAccountUser(value: unknown): DesktopAccountUser | null {
  if (!value || typeof value !== "object") return null;
  const { id, email, name, image } = value as Record<string, unknown>;
  if (typeof id !== "string" || !id || typeof email !== "string") return null;
  return {
    id,
    email,
    name: typeof name === "string" ? name : null,
    image: typeof image === "string" ? image : null,
  };
}

function isTimestamp(value: unknown): value is number {
  return typeof value === "number" && value > 0 && value < MAX_TIMESTAMP;
}

function sanitizeAccount(value: unknown): DesktopAccountCache | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { user: rawUser, lastCheckedAt, highestTimeSeen } = value as Record<string, unknown>;
  const user = parseAccountUser(rawUser);
  if (!user || !isTimestamp(lastCheckedAt) || !isTimestamp(highestTimeSeen)) return undefined;
  return { user, lastCheckedAt, highestTimeSeen };
}

export function loadDesktopConfig(configDir: string): DesktopConfig {
  const filePath = path.join(configDir, CONFIG_FILENAME);
  const defaults = defaultDesktopConfig();

  try {
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      (parsed.customDataDir !== undefined && typeof parsed.customDataDir !== "string")
    )
      throw new Error("Invalid settings");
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
      aiSource:
        parsed.aiSource === "cloud" || parsed.aiSource === "byok" ? parsed.aiSource : undefined,
      aiSourcePrompted: parsed.aiSourcePrompted === true,
      account: sanitizeAccount(parsed.account),
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return defaults;
    throw new Error(`Cannot read settings. Check this file and reopen Berryon.\n${filePath}`, {
      cause: error,
    });
  }
}

export function saveDesktopConfig(configDir: string, config: DesktopConfig): void {
  mkdirSync(configDir, { recursive: true });
  const filePath = path.join(configDir, CONFIG_FILENAME);
  const temp = `${filePath}.tmp-${crypto.randomUUID()}`;
  try {
    writeFileSync(temp, `${JSON.stringify(config, null, 2)}\n`, {
      mode: 0o600,
      flush: true,
      flag: "wx",
    });
    renameSync(temp, filePath);
  } finally {
    rmSync(temp, { force: true });
  }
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
