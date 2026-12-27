import crypto from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  powerMonitor,
  safeStorage,
  screen,
  session,
  shell,
} from "electron";
import type {
  DesktopConfig,
  DesktopInfo,
  DesktopSettingsPatch,
  SaveFileResult,
  UpdateStatusEvent,
} from "../shared/types";
import { launchBackendProcess, type StartedBackend } from "./backend-manager";
import {
  applyDesktopSettingsPatch,
  loadDesktopConfig,
  resolveDesktopDataDir,
  saveDesktopConfig,
} from "./config";
import { installDesktopMenu } from "./menu";
import { loadOrCreateDesktopSecrets } from "./secrets";
import {
  attachDesktopTokenHook,
  isAllowedExternalUrl,
  isSameDesktopOrigin,
  isTrustedIpcSender,
  validateDesktopSettingsPatch,
} from "./security";
import { createDesktopUpdater, type DesktopUpdater } from "./updater";

const MAX_SAVE_FILE_BYTES = 512 * 1024 * 1024;
const WORKSPACE_LOCK_FILENAME = ".berryon-desktop.lock";

let mainWindow: BrowserWindow | null = null;
let backend: StartedBackend | null = null;
let disposeTokenHook: (() => void) | null = null;
let desktopConfig: DesktopConfig;
let isQuitting = false;
let backendStopped = false;
let updater: DesktopUpdater | null = null;
let lastChosenDataDir: string | null = null;
let activeWorkspaceLockPath: string | null = null;

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireWorkspaceLock(dataDir: string): string {
  mkdirSync(dataDir, { recursive: true });
  const lockPath = path.join(dataDir, WORKSPACE_LOCK_FILENAME);
  if (existsSync(lockPath)) {
    try {
      const existing = JSON.parse(readFileSync(lockPath, "utf8")) as { pid?: number };
      if (
        typeof existing.pid === "number" &&
        existing.pid !== process.pid &&
        isProcessAlive(existing.pid)
      ) {
        throw new Error(
          `Another Berryon instance (PID ${existing.pid}) is already using workspace folder: ${dataDir}`,
        );
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("already using workspace folder")) {
        throw error;
      }
    }
  }
  writeFileSync(lockPath, `${JSON.stringify({ pid: process.pid, startedAt: Date.now() })}\n`, {
    mode: 0o600,
  });
  return lockPath;
}

function releaseWorkspaceLock(): void {
  if (!activeWorkspaceLockPath) return;
  try {
    if (existsSync(activeWorkspaceLockPath)) {
      const existing = JSON.parse(readFileSync(activeWorkspaceLockPath, "utf8")) as {
        pid?: number;
      };
      if (existing.pid === process.pid) {
        unlinkSync(activeWorkspaceLockPath);
      }
    }
  } catch {
    return;
  } finally {
    activeWorkspaceLockPath = null;
  }
}

function assertTrustedIpc(event: Electron.IpcMainInvokeEvent): void {
  const allowedOrigin = backend?.origin ?? "";
  const expectedId = mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.id : null;
  if (!isTrustedIpcSender(event, expectedId, allowedOrigin)) {
    throw new Error("Untrusted IPC sender");
  }
}

async function resolveProxyForBackend(config: DesktopConfig): Promise<string | undefined> {
  if (config.proxyMode === "direct") return undefined;
  if (config.proxyMode === "custom") return config.customProxyUrl;
  try {
    const resolved = await session.defaultSession.resolveProxy("https://api.openai.com");
    const match = /\b(?:PROXY|HTTPS)\s+([^\s;]+)/i.exec(resolved);
    if (match?.[1]) {
      return match[1].startsWith("http") ? match[1] : `http://${match[1]}`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function broadcastUpdateStatus(event: UpdateStatusEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("desktop:update-status", event);
  }
}

function isWindowBoundsVisible(bounds: NonNullable<DesktopConfig["windowBounds"]>): boolean {
  if (bounds.x === undefined || bounds.y === undefined) return false;
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    const overlapX =
      Math.min(bounds.x! + bounds.width, area.x + area.width) - Math.max(bounds.x!, area.x);
    const overlapY =
      Math.min(bounds.y! + bounds.height, area.y + area.height) - Math.max(bounds.y!, area.y);
    return overlapX >= 100 && overlapY >= 100;
  });
}

function createMainWindow(origin: string, configDir: string): BrowserWindow {
  const bounds = desktopConfig.windowBounds;
  const useSavedPosition = bounds !== undefined && isWindowBoundsVisible(bounds);
  const win = new BrowserWindow({
    width: bounds?.width ?? 1440,
    height: bounds?.height ?? 920,
    ...(useSavedPosition ? { x: bounds.x, y: bounds.y } : {}),
    minWidth: 1024,
    minHeight: 680,
    title: "Berryon",
    backgroundColor: "#09090B",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "index.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  win.once("ready-to-show", () => {
    win.show();
  });

  win.on("close", () => {
    if (!win.isDestroyed()) {
      desktopConfig = {
        ...desktopConfig,
        windowBounds: win.getBounds(),
      };
      saveDesktopConfig(configDir, desktopConfig);
    }
  });

  win.on("closed", () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  win.webContents.on("context-menu", (_event, params) => {
    if (!params.isEditable && !params.selectionText.trim()) return;
    Menu.buildFromTemplate([
      { role: "cut", enabled: params.editFlags.canCut },
      { role: "copy", enabled: params.editFlags.canCopy },
      { role: "paste", enabled: params.editFlags.canPaste },
      { type: "separator" },
      { role: "selectAll", enabled: params.editFlags.canSelectAll },
    ]).popup({ window: win });
  });

  win.webContents.on("will-navigate", (event, targetUrl) => {
    if (!isSameDesktopOrigin(targetUrl, origin)) {
      event.preventDefault();
      if (isAllowedExternalUrl(targetUrl)) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  win.webContents.on("will-redirect", (event, targetUrl) => {
    if (!isSameDesktopOrigin(targetUrl, origin)) {
      event.preventDefault();
      if (isAllowedExternalUrl(targetUrl)) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSameDesktopOrigin(url, origin)) {
      if (new URL(url).pathname.startsWith("/media/")) {
        const previewWin = new BrowserWindow({
          width: 1080,
          height: 760,
          title: "Berryon Media Preview",
          backgroundColor: "#09090B",
          webPreferences: {
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            webSecurity: true,
          },
        });
        void previewWin.loadURL(url);
        return { action: "deny" };
      }
      void win.loadURL(url);
      return { action: "deny" };
    }
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  void win.loadURL(origin);
  return win;
}

function registerIpcHandlers(params: {
  configDir: string;
  logsDir: string;
  weakSecretStorage: boolean;
}) {
  ipcMain.handle("desktop:get-info", (event): DesktopInfo => {
    assertTrustedIpc(event);
    const dataDir = backend?.dataDir ?? resolveDesktopDataDir(params.configDir, desktopConfig);
    return {
      isDesktop: true,
      appVersion: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      dataDir,
      mediaDir: backend?.mediaDir ?? path.join(dataDir, "media"),
      logsDir: params.logsDir,
      origin: backend?.origin ?? "",
      allowLocalByokUrls: desktopConfig.allowLocalByokUrls,
      proxyMode: desktopConfig.proxyMode,
      customProxyUrl: desktopConfig.customProxyUrl,
      weakSecretStorage: params.weakSecretStorage,
    };
  });

  ipcMain.handle("desktop:open-data-dir", async (event) => {
    assertTrustedIpc(event);
    const dir = backend?.dataDir ?? resolveDesktopDataDir(params.configDir, desktopConfig);
    mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
  });

  ipcMain.handle("desktop:open-logs-dir", async (event) => {
    assertTrustedIpc(event);
    mkdirSync(params.logsDir, { recursive: true });
    await shell.openPath(params.logsDir);
  });

  ipcMain.handle("desktop:open-external", async (event, url: string) => {
    assertTrustedIpc(event);
    if (typeof url !== "string" || !isAllowedExternalUrl(url)) return false;
    await shell.openExternal(url);
    return true;
  });

  ipcMain.handle(
    "desktop:save-file",
    async (event, rawRequest: unknown): Promise<SaveFileResult> => {
      assertTrustedIpc(event);
      if (!rawRequest || typeof rawRequest !== "object") {
        throw new Error("Invalid save-file payload");
      }
      const request = rawRequest as { defaultFileName?: unknown; data?: unknown };
      if (
        typeof request.defaultFileName !== "string" ||
        !(request.data instanceof Uint8Array || request.data instanceof ArrayBuffer)
      ) {
        throw new Error("Invalid save-file payload");
      }
      const buffer = Buffer.from(
        request.data instanceof ArrayBuffer ? new Uint8Array(request.data) : request.data,
      );
      if (buffer.byteLength > MAX_SAVE_FILE_BYTES) {
        throw new Error("File exceeds maximum allowed size");
      }
      const safeName = path.basename(request.defaultFileName) || `export-${Date.now()}`;
      const saveResult = await dialog.showSaveDialog({
        defaultPath: safeName,
      });
      if (saveResult.canceled || !saveResult.filePath) {
        return { canceled: true };
      }
      writeFileSync(saveResult.filePath, buffer);
      return { canceled: false, filePath: saveResult.filePath };
    },
  );

  ipcMain.handle("desktop:choose-data-dir", async (event) => {
    assertTrustedIpc(event);
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory", "createDirectory"],
      title: "Choose Berryon Workspace Data Folder",
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    lastChosenDataDir = result.filePaths[0] ? path.resolve(result.filePaths[0]) : null;
    return lastChosenDataDir;
  });

  ipcMain.handle(
    "desktop:update-settings",
    async (event, rawPatch: unknown): Promise<{ restartRequired: boolean }> => {
      assertTrustedIpc(event);
      const patch: DesktopSettingsPatch = validateDesktopSettingsPatch(rawPatch);
      if (patch.customDataDir !== undefined && patch.customDataDir !== "") {
        const resolved = path.resolve(patch.customDataDir);
        if (lastChosenDataDir !== resolved) {
          throw new Error("Workspace directory must be selected via the system folder dialog");
        }
        patch.customDataDir = resolved;
      }
      const { next, restartRequired } = applyDesktopSettingsPatch(desktopConfig, patch);
      const onlyLiveByokChange =
        patch.allowLocalByokUrls !== undefined &&
        patch.proxyMode === undefined &&
        patch.customProxyUrl === undefined &&
        patch.customDataDir === undefined;
      desktopConfig = next;
      saveDesktopConfig(params.configDir, desktopConfig);
      if (patch.allowLocalByokUrls !== undefined && backend) {
        backend.setAllowLocalByok(desktopConfig.allowLocalByokUrls);
      }
      return { restartRequired: onlyLiveByokChange && backend ? false : restartRequired };
    },
  );

  ipcMain.handle("desktop:relaunch", async (event) => {
    assertTrustedIpc(event);
    app.relaunch();
    app.quit();
  });

  ipcMain.handle("desktop:check-updates", async (event) => {
    assertTrustedIpc(event);
    await updater?.checkForUpdates();
  });

  ipcMain.handle("desktop:install-update", (event) => {
    assertTrustedIpc(event);
    updater?.installUpdate();
  });
}

async function boot() {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  await app.whenReady();

  const configDir = app.getPath("userData");
  const logsDir = path.join(configDir, "logs");
  mkdirSync(logsDir, { recursive: true });

  desktopConfig = loadDesktopConfig(configDir);
  let secrets: ReturnType<typeof loadOrCreateDesktopSecrets>;
  let secretsRecovered = false;
  try {
    secrets = loadOrCreateDesktopSecrets(configDir, safeStorage);
  } catch {
    const secretsFile = path.join(configDir, "desktop-secrets.json");
    if (existsSync(secretsFile)) {
      renameSync(secretsFile, path.join(configDir, `desktop-secrets.corrupt-${Date.now()}.json`));
    }
    secrets = loadOrCreateDesktopSecrets(configDir, safeStorage);
    secretsRecovered = true;
  }
  const dataDir = resolveDesktopDataDir(configDir, desktopConfig);
  try {
    activeWorkspaceLockPath = acquireWorkspaceLock(dataDir);
  } catch (error) {
    dialog.showErrorBox(
      "Berryon Workspace Already Open",
      error instanceof Error ? error.message : String(error),
    );
    app.quit();
    return;
  }
  const desktopAuthToken = crypto.randomBytes(32).toString("hex");
  const proxyUrl = await resolveProxyForBackend(desktopConfig);

  const allowedPermissions = new Set(["clipboard-read", "clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });

  updater = createDesktopUpdater(broadcastUpdateStatus);

  installDesktopMenu({
    openExamples: () => {
      if (!backend) return;
      if (!mainWindow || mainWindow.isDestroyed()) {
        mainWindow = createMainWindow(backend.origin, configDir);
      }
      void mainWindow.loadURL(`${backend.origin}/examples/`);
    },
    navigateBack: () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.webContents.navigationHistory.canGoBack()) {
          mainWindow.webContents.navigationHistory.goBack();
        }
      }
    },
    navigateForward: () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.webContents.navigationHistory.canGoForward()) {
          mainWindow.webContents.navigationHistory.goForward();
        }
      }
    },
    navigateHome: () => {
      if (!backend) return;
      if (!mainWindow || mainWindow.isDestroyed()) {
        mainWindow = createMainWindow(backend.origin, configDir);
      }
      void mainWindow.loadURL(`${backend.origin}/app`);
    },
    openDataDir: () => {
      void shell.openPath(dataDir);
    },
    openLogsDir: () => {
      void shell.openPath(logsDir);
    },
    checkForUpdates: () => {
      void updater?.checkForUpdates();
    },
    openDocs: () => {
      void shell.openExternal("https://github.com/Berryon/berryon");
    },
  });

  registerIpcHandlers({
    configDir,
    logsDir,
    weakSecretStorage: secrets.weakStorageWarning,
  });

  try {
    backend = await launchBackendProcess({
      logsDir,
      options: {
        dataDir,
        preferredPort: desktopConfig.preferredPort,
        betterAuthSecret: secrets.betterAuthSecret,
        byokEncryptionKey: secrets.byokEncryptionKey,
        desktopAuthToken,
        allowLocalByokUrls: desktopConfig.allowLocalByokUrls,
        proxyUrl,
        enableWorker: true,
      },
      onUnexpectedExit: (code) => {
        disposeTokenHook?.();
        disposeTokenHook = null;
        if (!isQuitting) {
          dialog.showErrorBox(
            "Berryon Backend Stopped",
            `The local Berryon service exited unexpectedly (code ${code}).\n\nLogs: ${path.join(logsDir, "backend.log")}`,
          );
          app.quit();
        }
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    dialog.showErrorBox(
      "Berryon Failed to Start",
      `Could not initialize the local Berryon service:\n\n${detail}\n\nLogs: ${path.join(logsDir, "backend.log")}`,
    );
    app.quit();
    return;
  }

  if (backend.port !== desktopConfig.preferredPort) {
    desktopConfig = { ...desktopConfig, preferredPort: backend.port };
    saveDesktopConfig(configDir, desktopConfig);
  }

  disposeTokenHook = attachDesktopTokenHook(
    session.defaultSession,
    backend.origin,
    desktopAuthToken,
  );

  session.defaultSession.on("will-download", (_event, item) => {
    const autoDownloadDir = process.env.BERRYON_AUTO_DOWNLOAD_DIR?.trim();
    if (!autoDownloadDir) return;
    mkdirSync(autoDownloadDir, { recursive: true });
    const safeName = path.basename(item.getFilename()) || `download-${Date.now()}`;
    item.setSavePath(path.join(autoDownloadDir, safeName));
  });

  powerMonitor.on("suspend", () => {
    void backend?.pauseWorker();
  });
  powerMonitor.on("resume", () => {
    backend?.resumeWorker();
  });

  mainWindow = createMainWindow(backend.origin, configDir);

  if (secretsRecovered) {
    dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "Local Encryption Keys Reset",
      message:
        "Berryon could not decrypt the previous local encryption keys and backed them up before regenerating new keys. Please re-enter any saved API keys in Settings.",
    });
  }

  if (app.isPackaged) {
    void updater.checkForUpdates();
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && backend) {
      mainWindow = createMainWindow(backend.origin, configDir);
    }
  });
}

app.on("before-quit", (event) => {
  if (backendStopped) return;
  event.preventDefault();
  if (isQuitting) return;
  isQuitting = true;
  try {
    disposeTokenHook?.();
  } catch {
    disposeTokenHook = null;
  }
  disposeTokenHook = null;
  void (backend ? backend.shutdown() : Promise.resolve()).finally(() => {
    backend = null;
    backendStopped = true;
    releaseWorkspaceLock();
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

void boot();
