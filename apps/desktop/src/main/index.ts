import crypto from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  net,
  powerMonitor,
  safeStorage,
  screen,
  session,
  shell,
} from "electron";
import type {
  DesktopAccountState,
  DesktopConfig,
  DesktopInfo,
  DesktopSettingsPatch,
  SaveFileResult,
} from "../shared/types";
import { type AccountManager, createAccountManager } from "./account";
import { type AccountBuild, resolveAccountBuild } from "./account-build";
import { createAccountClient } from "./account-client";
import { createAccountFetch, resolveAccountProxy } from "./account-network";
import { connectAccount } from "./account-sign-in";
import { launchBackendProcess, RestoreDeclined, type StartedBackend } from "./backend-manager";
import {
  applyDesktopSettingsPatch,
  loadDesktopConfig,
  resolveDesktopDataDir,
  saveDesktopConfig,
} from "./config";
import { installDesktopMenu } from "./menu";
import { createLeaveGuard, createQuitController, settledWithin } from "./quit";
import {
  clearAccountCredential,
  loadAccountCredential,
  saveAccountCredential,
  unlockSecrets,
} from "./secrets";
import {
  allowedNavigation,
  attachDesktopTokenHook,
  isAllowedExternalUrl,
  isSameDesktopOrigin,
  isTrustedIpcSender,
  parseAiSource,
  validateDesktopSettingsPatch,
} from "./security";
import { createUpdateFeedback } from "./update-feedback";
import { createDesktopUpdater, type DesktopUpdater } from "./updater";

const MAX_SAVE_FILE_BYTES = 512 * 1024 * 1024;
const ACCOUNT_TICK_MS = 60_000;
const STARTUP_QUIT_WAIT_MS = 15_000;

let mainWindow: BrowserWindow | null = null;
let backend: StartedBackend | null = null;
let launching: Promise<StartedBackend> | undefined;
let askingToRestore = false;
let disposeTokenHook: (() => void) | null = null;
let desktopConfig: DesktopConfig;

let updater: DesktopUpdater | null = null;
let account: AccountManager | null = null;
let lastChosenDataDir: string | null = null;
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

function focusApp(configDir: string): void {
  if (!backend || quit.pending) return;
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow(backend.origin, configDir);
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  app.focus({ steal: true });
}

async function createDesktopAccount(
  configDir: string,
  build: AccountBuild,
): Promise<AccountManager> {
  const proxy = resolveAccountProxy(desktopConfig);
  const accountSession = session.fromPartition("berryon-account", { cache: false });
  await accountSession.setProxy(proxy.config);
  const client = createAccountClient({
    apiOrigin: build.apiOrigin,
    appVersion: app.getVersion(),
    fetch: createAccountFetch(
      (options) => net.request({ ...options, session: accountSession }),
      proxy.credentials,
    ),
  });
  const openExternal = async (url: string) => {
    if (!isAllowedExternalUrl(url) && !isSameDesktopOrigin(url, build.webOrigin))
      throw new Error("Blocked external URL");
    await shell.openExternal(url);
  };
  return createAccountManager({
    required: build.requireAccount,
    webOrigin: build.webOrigin,
    apiOrigin: build.apiOrigin,
    appVersion: app.getVersion(),
    client,
    async connect(signal, discard) {
      const result = await connectAccount({
        webOrigin: build.webOrigin,
        deviceName:
          os
            .hostname()
            .replace(/\.local$/, "")
            .slice(0, 64) || "Berryon Desktop",
        platform: process.platform,
        locale: app.getLocale().toLowerCase().startsWith("zh") ? "zh" : "en",
        signal,
        openExternal,
        exchange: client.exchange,
        discard,
      });
      if (result.ok || (result.error && result.error !== "timeout")) focusApp(configDir);
      return result;
    },
    credentials: {
      load: () => loadAccountCredential(configDir, safeStorage),
      save: (credential) => saveAccountCredential(configDir, safeStorage, credential),
      clear: () => clearAccountCredential(configDir),
    },
    settings: {
      read: () => desktopConfig,
      write(patch) {
        desktopConfig = { ...desktopConfig, ...patch };
        saveDesktopConfig(configDir, desktopConfig);
      },
    },
    now: () => Date.now(),
    monotonic: () => performance.now(),
    openExternal,
    activeGenerations: async () => (await backend?.countActiveGenerations()) ?? 0,
    async confirmSignOut() {
      const options: Electron.MessageBoxOptions = {
        type: "warning",
        message: "Generations are still running.",
        detail:
          "Berryon Cloud generations will wait until you sign in to this account again. Your projects and API keys stay on this computer.",
        buttons: ["Stay Signed In", "Sign Out"],
        defaultId: 0,
        cancelId: 0,
      };
      const { response } = await (mainWindow && !mainWindow.isDestroyed()
        ? dialog.showMessageBox(mainWindow, options)
        : dialog.showMessageBox(options));
      return response === 1;
    },
    onState(state) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("desktop:account-state", state);
      }
    },
    onSession: (cloudSession) => backend?.setCloudSession(cloudSession),
  });
}

function registerAccountIpcHandlers(manager: AccountManager): void {
  ipcMain.handle("desktop:account-get-state", (event): DesktopAccountState => {
    assertTrustedIpc(event);
    return manager.getState();
  });
  ipcMain.handle("desktop:account-set-ai-source", (event, source: unknown) => {
    assertTrustedIpc(event);
    manager.setAiSource(parseAiSource(source));
  });
  const actions = {
    "sign-in": manager.signIn,
    "cancel-sign-in": manager.cancelSignIn,
    "sign-out": manager.signOut,
    refresh: manager.refresh,
    "open-top-up": manager.openTopUp,
    "open-usage": manager.openUsage,
  };
  for (const [name, action] of Object.entries(actions)) {
    ipcMain.handle(`desktop:account-${name}`, async (event) => {
      assertTrustedIpc(event);
      await action();
    });
  }
}

const updateFeedback = createUpdateFeedback({
  send(event) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("desktop:update-status", event);
    }
  },
  notify(message) {
    void dialog.showMessageBox({ type: "info", message });
  },
});

function checkForUpdatesManually(): void {
  if (updateFeedback.requested()) void updater?.checkForUpdates();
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

const ERR_ABORTED = -3;
const windows = new Map<number, "app" | "preview">();
const leaveGuards = new WeakMap<BrowserWindow, (action: () => void) => void>();

function leavePage(win: BrowserWindow, action: () => unknown) {
  if (win.isDestroyed()) return;
  const run = () => {
    if (!win.isDestroyed()) void Promise.resolve(action()).catch(() => undefined);
  };
  const leave = leaveGuards.get(win);
  if (leave) leave(run);
  else run();
}

app.on("web-contents-created", (_event, contents) => {
  const id = contents.id;
  const guard = (event: { url: string; isMainFrame: boolean; preventDefault: () => void }) => {
    const kind = windows.get(id);
    if (allowedNavigation(event.url, backend?.origin ?? "", kind)) return;
    event.preventDefault();
    if (kind === "app" && event.isMainFrame && isAllowedExternalUrl(event.url))
      void shell.openExternal(event.url);
  };
  contents.on("will-frame-navigate", guard);
  contents.on("will-redirect", guard);
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.once("destroyed", () => windows.delete(id));
});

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

  const guard = createLeaveGuard(
    () => {
      if (!win.isDestroyed()) win.close();
    },
    (leaving) => {
      let discardLabel = quit.pending ? "Quit Without Saving" : "Close Without Saving";
      if (leaving) discardLabel = "Leave Without Saving";
      const discard =
        dialog.showMessageBoxSync(win, {
          type: "warning",
          message: "Some changes have not been saved.",
          buttons: ["Keep Open", discardLabel],
          defaultId: 0,
          cancelId: 0,
        }) === 1;
      if (!discard) quit.cancel();
      return discard;
    },
  );
  leaveGuards.set(win, guard.leave);
  win.webContents.on("did-navigate", () => guard.reset());
  win.webContents.on("did-fail-load", (_event, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== ERR_ABORTED) guard.reset();
  });
  win.webContents.on("will-prevent-unload", (event) => {
    if (guard.blocked()) event.preventDefault();
  });
  win.on("close", () => {
    if (guard.closing() && !win.isDestroyed()) {
      desktopConfig = {
        ...desktopConfig,
        windowBounds: win.getBounds(),
      };
      try {
        saveDesktopConfig(configDir, desktopConfig);
      } catch (error) {
        console.error(error);
      }
    }
  });

  win.on("closed", () => {
    guard.reset();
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

  windows.set(win.webContents.id, "app");
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (allowedNavigation(url, origin, "app")) {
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
        previewWin.webContents.on("will-prevent-unload", (event) => event.preventDefault());
        windows.set(previewWin.webContents.id, "preview");
        void previewWin.loadURL(url);
        return { action: "deny" };
      }
      leavePage(win, () => win.loadURL(url));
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
      saveDesktopConfig(params.configDir, next);
      desktopConfig = next;
      if (patch.allowLocalByokUrls !== undefined && backend) {
        await backend.setAllowLocalByok(desktopConfig.allowLocalByokUrls);
      }
      return { restartRequired: onlyLiveByokChange && backend ? false : restartRequired };
    },
  );

  ipcMain.handle("desktop:relaunch", async (event) => {
    assertTrustedIpc(event);
    quit.request("relaunch");
  });

  ipcMain.handle("desktop:check-updates", async (event) => {
    assertTrustedIpc(event);
    await updater?.checkForUpdates();
  });

  ipcMain.handle("desktop:get-update-status", (event) => {
    assertTrustedIpc(event);
    return updateFeedback.latest();
  });

  ipcMain.handle("desktop:install-update", (event) => {
    assertTrustedIpc(event);
    if (app.isPackaged) quit.request("install");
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
  const accountBuild = resolveAccountBuild(app.isPackaged, process.env);

  const configDir = app.getPath("userData");
  const logsDir = path.join(configDir, "logs");
  mkdirSync(logsDir, { recursive: true });

  desktopConfig = loadDesktopConfig(configDir);
  const secrets = await unlockSecrets(configDir, safeStorage, async () => {
    const { response } = await dialog.showMessageBox({
      type: "warning",
      message: "Berryon could not unlock your keys.",
      detail: "Allow access and retry. Resetting will stop your saved API keys from working.",
      buttons: ["Retry", "Quit", "Reset Keys"],
      defaultId: 0,
      cancelId: 1,
    });
    return response === 0 ? "retry" : response === 2 ? "reset" : "quit";
  });
  if (!secrets) {
    app.quit();
    return;
  }
  const dataDir = resolveDesktopDataDir(configDir, desktopConfig);
  const desktopAuthToken = crypto.randomBytes(32).toString("hex");
  const proxyUrl = await resolveProxyForBackend(desktopConfig);

  const allowedPermissions = new Set(["clipboard-read", "clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });

  updater = createDesktopUpdater(updateFeedback.receive);

  installDesktopMenu({
    openExamples: () => {
      if (!backend || quit.pending) return;
      if (!mainWindow || mainWindow.isDestroyed()) {
        mainWindow = createMainWindow(backend.origin, configDir);
      }
      const win = mainWindow;
      const examples = `${backend.origin}/examples/`;
      leavePage(win, () => win.loadURL(examples));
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
      if (!backend || quit.pending) return;
      if (!mainWindow || mainWindow.isDestroyed()) {
        mainWindow = createMainWindow(backend.origin, configDir);
        void mainWindow.loadURL(`${backend.origin}/app`);
        return;
      }
      const win = mainWindow;
      const home = `${backend.origin}/app`;
      leavePage(win, () => win.loadURL(home));
    },
    reload: (focused, ignoreCache) => {
      if (quit.pending || !(focused instanceof BrowserWindow)) return;
      leavePage(focused, () =>
        ignoreCache ? focused.webContents.reloadIgnoringCache() : focused.webContents.reload(),
      );
    },
    openDataDir: () => {
      void shell.openPath(dataDir);
    },
    openLogsDir: () => {
      void shell.openPath(logsDir);
    },
    checkForUpdates: () => {
      checkForUpdatesManually();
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

  account = await createDesktopAccount(configDir, accountBuild);
  registerAccountIpcHandlers(account);
  account.start();
  const cloudSession = account.getSession();

  if (quit.pending) return;
  try {
    launching = launchBackendProcess({
      cloudSession,
      onAccountRejected: () => void account?.refresh(),
      onBalanceSpent: () => account?.onBalanceSpent(),
      confirmRestore: async (date) => {
        if (quit.pending) return false;
        askingToRestore = true;
        const { response } = await dialog.showMessageBox({
          type: "warning",
          message: "Berryon could not open your database.",
          detail: `Restore the backup from ${date.toLocaleString()}? Later changes will be missing. Your original database will be kept.`,
          buttons: ["Quit", "Restore Backup"],
          defaultId: 0,
          cancelId: 0,
        });
        askingToRestore = false;
        return response === 1 && !quit.pending;
      },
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
        if (!quit.pending) {
          dialog.showErrorBox(
            "Berryon Backend Stopped",
            `The local Berryon service exited unexpectedly (code ${code}).\n\nLogs: ${path.join(logsDir, "backend.log")}`,
          );
          app.quit();
        }
      },
    });
    const started = await launching;
    if (quit.pending) return;
    backend = started;
  } catch (error) {
    if (!(error instanceof RestoreDeclined)) reportStartFailure(error);
    app.quit();
    return;
  }

  if (account.getSession() !== cloudSession) backend.setCloudSession(account.getSession());

  if (backend.port !== desktopConfig.preferredPort) {
    desktopConfig = { ...desktopConfig, preferredPort: backend.port };
    saveDesktopConfig(configDir, desktopConfig);
  }

  disposeTokenHook = attachDesktopTokenHook(
    session.defaultSession,
    backend.origin,
    desktopAuthToken,
    windows,
  );

  session.defaultSession.on("will-download", (_event, item) => {
    const autoDownloadDir = process.env.BERRYON_AUTO_DOWNLOAD_DIR?.trim();
    if (!autoDownloadDir) return;
    mkdirSync(autoDownloadDir, { recursive: true });
    const safeName = path.basename(item.getFilename()) || `download-${Date.now()}`;
    item.setSavePath(path.join(autoDownloadDir, safeName));
  });

  powerMonitor.on("shutdown", (event?: Electron.Event) => {
    event?.preventDefault();
    app.quit();
  });
  powerMonitor.on("suspend", () => {
    void backend?.pauseWorker();
  });
  powerMonitor.on("resume", () => {
    backend?.resumeWorker();
    void account?.refresh();
  });
  app.on("browser-window-focus", () => account?.onFocus());
  setInterval(() => account?.tick(), ACCOUNT_TICK_MS).unref();

  mainWindow = createMainWindow(backend.origin, configDir);

  if (app.isPackaged) {
    void updater.checkForUpdates();
  }

  app.on("activate", () => {
    if (!quit.pending && BrowserWindow.getAllWindows().length === 0 && backend) {
      mainWindow = createMainWindow(backend.origin, configDir);
    }
  });
}

const quit = createQuitController({
  closeWindows() {
    const open = BrowserWindow.getAllWindows();
    for (const win of open) {
      if (win.isDestroyed()) continue;
      if (win === mainWindow) win.close();
      else win.destroy();
    }
    return open.length > 0;
  },
  async stopBackend() {
    disposeTokenHook?.();
    disposeTokenHook = null;
    const starting = askingToRestore ? undefined : launching;
    const running = backend ?? (await settledWithin(starting, STARTUP_QUIT_WAIT_MS));
    await running?.shutdown();
    backend = null;
  },
  finish(action) {
    if (action === "relaunch") app.relaunch();
    if (action === "install" && updater) {
      updater.installUpdate();
      setTimeout(() => app.quit(), 5000).unref();
      return;
    }
    app.quit();
  },
});

app.on("before-quit", (event) => {
  if (quit.stopped) return;
  event.preventDefault();
  quit.request("quit");
});

app.on("window-all-closed", () => {
  if (quit.pending) quit.windowsClosed();
  else if (process.platform !== "darwin") app.quit();
});

function reportStartFailure(error: unknown) {
  if (quit.pending) return;
  dialog.showErrorBox(
    "Berryon Failed to Start",
    error instanceof Error ? error.message : String(error),
  );
}

void boot().catch((error) => {
  reportStartFailure(error);
  app.quit();
});
