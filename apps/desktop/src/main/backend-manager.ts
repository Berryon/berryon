import { createWriteStream, existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import type { DesktopRuntimeOptions } from "@repo/api/desktop-runtime";
import { app, type UtilityProcess, utilityProcess } from "electron";
import type { CloudSession } from "../shared/cloud-session";

const MAX_BACKEND_LOG_BYTES = 5 * 1024 * 1024;

function rotateBackendLogIfNeeded(logFile: string): void {
  try {
    if (existsSync(logFile) && statSync(logFile).size > MAX_BACKEND_LOG_BYTES) {
      renameSync(logFile, `${logFile}.1`);
    }
  } catch {
    return;
  }
}

function buildSanitizedBackendEnv(): NodeJS.ProcessEnv {
  const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;
  delete cleanEnv.HTTP_PROXY;
  delete cleanEnv.HTTPS_PROXY;
  delete cleanEnv.ALL_PROXY;
  delete cleanEnv.http_proxy;
  delete cleanEnv.https_proxy;
  delete cleanEnv.all_proxy;
  delete cleanEnv.ALLOW_LOCAL_BYOK_URLS;
  cleanEnv.NODE_ENV = "production";
  return cleanEnv;
}

export interface StartedBackend {
  port: number;
  origin: string;
  dataDir: string;
  mediaDir: string;
  pauseWorker: () => Promise<void>;
  resumeWorker: () => void;
  setAllowLocalByok: (enabled: boolean) => Promise<void>;
  setCloudSession: (session: CloudSession | null) => void;
  countActiveGenerations: () => Promise<number>;
  shutdown: () => Promise<void>;
}

export interface BackendResources {
  backendEntry: string;
  webDistDir: string;
  migrationsFolder: string;
  examplesDir?: string;
  ffmpegPath?: string;
  ffprobePath?: string;
}

export function resolveBackendResources(): BackendResources {
  const isPackaged = app.isPackaged;
  const binExt = process.platform === "win32" ? ".exe" : "";

  if (isPackaged) {
    const resDir = process.resourcesPath;
    const ffmpegCandidate = path.join(resDir, "bin", `ffmpeg${binExt}`);
    const ffprobeCandidate = path.join(resDir, "bin", `ffprobe${binExt}`);
    return {
      backendEntry: path.join(app.getAppPath(), "dist", "backend", "entry.mjs"),
      webDistDir: path.join(resDir, "web-client"),
      migrationsFolder: path.join(resDir, "drizzle"),
      examplesDir: path.join(resDir, "examples"),
      ...(existsSync(ffmpegCandidate) ? { ffmpegPath: ffmpegCandidate } : {}),
      ...(existsSync(ffprobeCandidate) ? { ffprobePath: ffprobeCandidate } : {}),
    };
  }

  const desktopRoot = path.resolve(__dirname, "..", "..");
  const repoRoot = path.resolve(desktopRoot, "..", "..");
  return {
    backendEntry: path.join(desktopRoot, "dist", "backend", "entry.mjs"),
    webDistDir: path.join(repoRoot, "apps", "web", "build", "client"),
    migrationsFolder: path.join(repoRoot, "apps", "api", "drizzle"),
    examplesDir: path.join(repoRoot, "examples"),
  };
}

export class RestoreDeclined extends Error {}

class StartupFailure extends Error {
  constructor(
    message: string,
    readonly backup?: string,
  ) {
    super(message);
  }
}

interface LaunchOptions {
  confirmRestore: (date: Date) => Promise<boolean>;
  options: DesktopRuntimeOptions;
  cloudSession?: CloudSession | null;
  onAccountRejected?: () => void;
  onBalanceSpent?: () => void;
  logsDir: string;
  onUnexpectedExit: (code: number) => void;
}

export async function launchBackendProcess(params: LaunchOptions): Promise<StartedBackend> {
  try {
    return await start(params);
  } catch (error) {
    if (!(error instanceof StartupFailure) || !error.backup) throw error;
    if (!(await params.confirmRestore(new Date(Number(error.backup.split("-")[0])))))
      throw new RestoreDeclined();
    return start(params, error.backup);
  }
}

async function start(params: LaunchOptions, restore?: string): Promise<StartedBackend> {
  mkdirSync(params.logsDir, { recursive: true });
  const logFile = path.join(params.logsDir, "backend.log");
  rotateBackendLogIfNeeded(logFile);
  const logStream = createWriteStream(logFile, { flags: "a" });
  const resources = resolveBackendResources();

  const child: UtilityProcess = utilityProcess.fork(resources.backendEntry, [], {
    stdio: "pipe",
    serviceName: "berryon-backend",
    env: buildSanitizedBackendEnv(),
  });

  child.stdout?.on("data", (chunk: Buffer) => {
    logStream.write(chunk);
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    logStream.write(chunk);
  });

  let expectedShutdown = false;
  let exited = false;
  child.once("exit", () => {
    exited = true;
    logStream.end();
  });
  logStream.on("error", (error) => console.error(error));

  const ready = await new Promise<{
    port: number;
    origin: string;
    dataDir: string;
    mediaDir: string;
  }>((resolve, reject) => {
    const timedOut = () => {
      expectedShutdown = true;
      child.kill();
      reject(new Error("Timed out waiting for Berryon desktop backend to start"));
    };
    let timeout = setTimeout(timedOut, 30_000);
    let failure: StartupFailure | undefined;

    const onMessage = (message: Record<string, unknown>) => {
      if (message.type === "preparing-database") {
        clearTimeout(timeout);
        timeout = setTimeout(timedOut, 30 * 60_000);
      } else if (message.type === "ready") {
        clearTimeout(timeout);
        child.off("message", onMessage);
        resolve({
          port: Number(message.port),
          origin: String(message.origin),
          dataDir: String(message.dataDir),
          mediaDir: String(message.mediaDir),
        });
      } else if (message.type === "error") {
        clearTimeout(timeout);
        child.off("message", onMessage);
        failure = new StartupFailure(
          String(message.message ?? "Backend failed to initialize"),
          typeof message.backup === "string" ? message.backup : undefined,
        );
        child.kill();
      }
    };

    child.on("message", onMessage);
    child.once("exit", (code) => {
      clearTimeout(timeout);
      if (!expectedShutdown) {
        reject(failure ?? new Error(`Berryon backend exited during startup with code ${code}`));
      }
    });

    child.postMessage({
      type: "init",
      restore,
      cloudSession: params.cloudSession ?? null,
      options: {
        ...params.options,
        webDistDir: params.options.webDistDir ?? resources.webDistDir,
        migrationsFolder: params.options.migrationsFolder ?? resources.migrationsFolder,
        examplesDir: params.options.examplesDir ?? resources.examplesDir,
        ...(resources.ffmpegPath ? { ffmpegPath: resources.ffmpegPath } : {}),
        ...(resources.ffprobePath ? { ffprobePath: resources.ffprobePath } : {}),
      },
    });
  });

  child.on("exit", (code) => {
    if (!expectedShutdown) {
      params.onUnexpectedExit(code);
    }
  });

  const request = (message: Record<string, unknown>, reply: string, timeoutMs: number) =>
    new Promise<Record<string, unknown> | undefined>((resolve) => {
      if (expectedShutdown || exited) {
        resolve(undefined);
        return;
      }
      const finish = (received?: Record<string, unknown>) => {
        clearTimeout(timer);
        child.off("message", onMessage);
        child.off("exit", onExit);
        resolve(received);
      };
      const onExit = () => finish();
      const onMessage = (received: Record<string, unknown>) => {
        if (received.type === reply) finish(received);
      };
      const timer = setTimeout(finish, timeoutMs);
      child.on("message", onMessage);
      child.once("exit", onExit);
      child.postMessage(message);
    });

  child.on("message", (message: Record<string, unknown>) => {
    if (message.type === "account-rejected") params.onAccountRejected?.();
    if (message.type === "balance-spent") params.onBalanceSpent?.();
  });

  const pauseWorker = async () => {
    await request({ type: "pause-worker" }, "worker-paused", 10_000);
  };

  const resumeWorker = () => {
    if (!expectedShutdown && !exited) {
      child.postMessage({ type: "resume-worker" });
    }
  };

  const setAllowLocalByok = async (enabled: boolean) => {
    await request({ type: "set-allow-local-byok", enabled }, "allow-local-byok-updated", 3000);
  };

  const setCloudSession = (session: CloudSession | null) => {
    if (!expectedShutdown && !exited) child.postMessage({ type: "set-cloud-session", session });
  };

  const countActiveGenerations = async () => {
    const reply = await request({ type: "count-active-generations" }, "active-generations", 2000);
    return typeof reply?.count === "number" ? reply.count : 0;
  };

  const shutdown = () =>
    new Promise<void>((resolve) => {
      if (expectedShutdown || exited) {
        resolve();
        return;
      }
      expectedShutdown = true;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      let postKillTimer: ReturnType<typeof setTimeout> | undefined;
      const forceKillTimer = setTimeout(() => {
        child.kill();
        postKillTimer = setTimeout(finish, 500);
      }, 4000);

      child.once("exit", () => {
        clearTimeout(forceKillTimer);
        if (postKillTimer) clearTimeout(postKillTimer);
        finish();
      });

      child.postMessage({ type: "shutdown" });
    });

  return {
    ...ready,
    pauseWorker,
    resumeWorker,
    setAllowLocalByok,
    setCloudSession,
    countActiveGenerations,
    shutdown,
  };
}
