import { createWriteStream, existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import type { DesktopRuntimeOptions } from "@repo/api/desktop-runtime";
import { app, type UtilityProcess, utilityProcess } from "electron";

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
  setAllowLocalByok: (enabled: boolean) => void;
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

export async function launchBackendProcess(params: {
  options: DesktopRuntimeOptions;
  logsDir: string;
  onUnexpectedExit: (code: number) => void;
}): Promise<StartedBackend> {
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

  const ready = await new Promise<{
    port: number;
    origin: string;
    dataDir: string;
    mediaDir: string;
  }>((resolve, reject) => {
    const timeout = setTimeout(() => {
      expectedShutdown = true;
      child.kill();
      reject(new Error("Timed out waiting for Berryon desktop backend to start"));
    }, 30_000);

    const onMessage = (message: Record<string, unknown>) => {
      if (message.type === "ready") {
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
        reject(new Error(String(message.message ?? "Backend failed to initialize")));
      }
    };

    child.on("message", onMessage);
    child.once("exit", (code) => {
      clearTimeout(timeout);
      if (!expectedShutdown) {
        reject(new Error(`Berryon backend exited during startup with code ${code}`));
      }
    });

    child.postMessage({
      type: "init",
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
    logStream.end();
    if (!expectedShutdown) {
      params.onUnexpectedExit(code);
    }
  });

  const pauseWorker = () =>
    new Promise<void>((resolve) => {
      if (expectedShutdown) {
        resolve();
        return;
      }
      const timer = setTimeout(resolve, 10_000);
      const onMsg = (msg: Record<string, unknown>) => {
        if (msg.type === "worker-paused") {
          clearTimeout(timer);
          child.off("message", onMsg);
          resolve();
        }
      };
      child.on("message", onMsg);
      child.postMessage({ type: "pause-worker" });
    });

  const resumeWorker = () => {
    if (!expectedShutdown) {
      child.postMessage({ type: "resume-worker" });
    }
  };

  const setAllowLocalByok = (enabled: boolean) => {
    if (!expectedShutdown) {
      child.postMessage({ type: "set-allow-local-byok", enabled });
    }
  };

  const shutdown = () =>
    new Promise<void>((resolve) => {
      if (expectedShutdown) {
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
        postKillTimer = setTimeout(finish, 2000);
      }, 10_000);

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
    shutdown,
  };
}
