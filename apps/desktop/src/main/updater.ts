import { app } from "electron";
import { autoUpdater } from "electron-updater";
import type { UpdateStatusEvent } from "../shared/types";

export interface DesktopUpdater {
  checkForUpdates(): Promise<void>;
  installUpdate(): void;
}

export function createDesktopUpdater(onStatus: (event: UpdateStatusEvent) => void): DesktopUpdater {
  if (!app.isPackaged) {
    return {
      checkForUpdates: async () => {
        onStatus({ status: "not-available", message: "Updates disabled in development build" });
      },
      installUpdate: () => undefined,
    };
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    onStatus({ status: "checking" });
  });
  autoUpdater.on("update-available", (info) => {
    onStatus({ status: "available", version: info.version });
  });
  autoUpdater.on("update-not-available", (info) => {
    onStatus({ status: "not-available", version: info.version });
  });
  autoUpdater.on("download-progress", (progress) => {
    onStatus({ status: "downloading", progress: Math.round(progress.percent) });
  });
  autoUpdater.on("update-downloaded", (info) => {
    onStatus({ status: "downloaded", version: info.version });
  });
  autoUpdater.on("error", (err) => {
    onStatus({ status: "error", message: err?.message || "Update check failed" });
  });

  return {
    checkForUpdates: async () => {
      try {
        await autoUpdater.checkForUpdates();
      } catch (err) {
        onStatus({
          status: "error",
          message: err instanceof Error ? err.message : "Update check failed",
        });
      }
    },
    installUpdate: () => {
      autoUpdater.quitAndInstall();
    },
  };
}
