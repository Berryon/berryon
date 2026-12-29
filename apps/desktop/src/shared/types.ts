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
  aiSource?: DesktopAiSource;
  aiSourcePrompted?: boolean;
  account?: DesktopAccountCache;
}

export type DesktopAiSource = "cloud" | "byok";

export interface DesktopAccountUser {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
}

export interface DesktopAccountCache {
  user: DesktopAccountUser;
  lastCheckedAt: number;
  highestTimeSeen: number;
}

export type DesktopAccountError = "timeout" | "denied" | "network" | "client_outdated";

export interface DesktopAccountState {
  required: boolean;
  status: "loading" | "signed_out" | "connecting" | "signed_in" | "verification_required";
  user: DesktopAccountUser | null;
  balanceMicroUsd: number | null;
  offline: boolean;
  aiSource: DesktopAiSource | null;
  aiSourcePrompted: boolean;
  error: DesktopAccountError | null;
}

export interface DesktopAccountBridge {
  getState(): Promise<DesktopAccountState>;
  signIn(): Promise<void>;
  cancelSignIn(): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
  setAiSource(source: DesktopAiSource | null): Promise<void>;
  openTopUp(): Promise<void>;
  openUsage(): Promise<void>;
  onChange(listener: (state: DesktopAccountState) => void): () => void;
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
  account: DesktopAccountBridge;
}
