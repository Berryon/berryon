import { contextBridge, ipcRenderer } from "electron";
import type {
  BerryonDesktopBridge,
  DesktopAccountState,
  DesktopAiSource,
  DesktopSettingsPatch,
  SaveFileRequest,
  UpdateStatusEvent,
} from "../shared/types";

const bridge: BerryonDesktopBridge = {
  getInfo: () => ipcRenderer.invoke("desktop:get-info"),
  openDataDir: () => ipcRenderer.invoke("desktop:open-data-dir"),
  openLogsDir: () => ipcRenderer.invoke("desktop:open-logs-dir"),
  openExternal: (url: string) => ipcRenderer.invoke("desktop:open-external", url),
  saveFile: (request: SaveFileRequest) => ipcRenderer.invoke("desktop:save-file", request),
  chooseDataDir: () => ipcRenderer.invoke("desktop:choose-data-dir"),
  updateSettings: (patch: DesktopSettingsPatch) =>
    ipcRenderer.invoke("desktop:update-settings", patch),
  relaunch: () => ipcRenderer.invoke("desktop:relaunch"),
  checkForUpdates: () => ipcRenderer.invoke("desktop:check-updates"),
  installUpdate: () => ipcRenderer.invoke("desktop:install-update"),
  onUpdateStatus: (listener: (event: UpdateStatusEvent) => void) => {
    const handler = (_ipcEvent: Electron.IpcRendererEvent, payload: UpdateStatusEvent) => {
      listener(payload);
    };
    ipcRenderer.on("desktop:update-status", handler);
    let active = true;
    void ipcRenderer
      .invoke("desktop:get-update-status")
      .then((latest: UpdateStatusEvent | null) => {
        if (active && latest?.status === "downloaded") listener(latest);
      });
    return () => {
      active = false;
      ipcRenderer.removeListener("desktop:update-status", handler);
    };
  },
  account: {
    getState: () => ipcRenderer.invoke("desktop:account-get-state"),
    signIn: () => ipcRenderer.invoke("desktop:account-sign-in"),
    cancelSignIn: () => ipcRenderer.invoke("desktop:account-cancel-sign-in"),
    signOut: () => ipcRenderer.invoke("desktop:account-sign-out"),
    refresh: () => ipcRenderer.invoke("desktop:account-refresh"),
    setAiSource: (source: DesktopAiSource | null) =>
      ipcRenderer.invoke("desktop:account-set-ai-source", source),
    openTopUp: () => ipcRenderer.invoke("desktop:account-open-top-up"),
    openUsage: () => ipcRenderer.invoke("desktop:account-open-usage"),
    onChange: (listener: (state: DesktopAccountState) => void) => {
      const handler = (_ipcEvent: Electron.IpcRendererEvent, state: DesktopAccountState) => {
        listener(state);
      };
      ipcRenderer.on("desktop:account-state", handler);
      return () => {
        ipcRenderer.removeListener("desktop:account-state", handler);
      };
    },
  },
};

contextBridge.exposeInMainWorld("berryonDesktop", bridge);
