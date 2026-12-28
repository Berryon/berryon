import { contextBridge, ipcRenderer } from "electron";
import type {
  BerryonDesktopBridge,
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
};

contextBridge.exposeInMainWorld("berryonDesktop", bridge);
