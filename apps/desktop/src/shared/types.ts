export type ProxyMode = "system" | "direct" | "custom";

export interface WindowBounds {
  width: number;
  height: number;
  x?: number;
  y?: number;
}

export interface DesktopConfig {
  preferredPort: number;
  customDataDir?: string;
  allowLocalByokUrls: boolean;
  proxyMode: ProxyMode;
  customProxyUrl?: string;
  windowBounds?: WindowBounds;
}

export interface DesktopInfo {
  isDesktop: true;
  appVersion: string;
  platform: NodeJS.Platform;
  arch: string;
  dataDir: string;
  mediaDir: string;
  logsDir: string;
  origin: string;
  allowLocalByokUrls: boolean;
  proxyMode: ProxyMode;
  customProxyUrl?: string;
  weakSecretStorage: boolean;
}

export interface DesktopSettingsPatch {
  allowLocalByokUrls?: boolean;
  proxyMode?: ProxyMode;
  customProxyUrl?: string;
  customDataDir?: string;
}

export interface SaveFileRequest {
  defaultFileName: string;
  mimeType?: string;
  data: Uint8Array;
}

export interface SaveFileResult {
  canceled: boolean;
  filePath?: string;
}

export interface UpdateStatusEvent {
  status:
    | "idle"
    | "checking"
    | "available"
    | "not-available"
    | "downloading"
    | "downloaded"
    | "error";
  version?: string;
  progress?: number;
  message?: string;
}

export interface BerryonDesktopBridge {
  getInfo(): Promise<DesktopInfo>;
  openDataDir(): Promise<void>;
  openLogsDir(): Promise<void>;
  openExternal(url: string): Promise<boolean>;
  saveFile(request: SaveFileRequest): Promise<SaveFileResult>;
  chooseDataDir(): Promise<string | null>;
  updateSettings(patch: DesktopSettingsPatch): Promise<{ restartRequired: boolean }>;
  relaunch(): Promise<void>;
  checkForUpdates(): Promise<void>;
  installUpdate(): Promise<void>;
  onUpdateStatus(listener: (event: UpdateStatusEvent) => void): () => void;
}
