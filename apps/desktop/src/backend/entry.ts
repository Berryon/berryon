import path from "node:path";
import { DatabaseOpenError, latestBackup, restoreDatabase } from "@repo/api/desktop-backup";
import type { DesktopRuntimeHandle, DesktopRuntimeOptions } from "@repo/api/desktop-runtime";
import {
  onDesktopAccountRejected,
  onDesktopBalanceSpent,
  startDesktopRuntime,
} from "@repo/api/desktop-runtime";
import { countActiveGenerations } from "./active-generations";
import { applyCloudSession } from "./cloud-session";
import { createShutdownHandler } from "./shutdown";
import { acquireWorkspaceLock } from "./workspace-lock";

type HostMessage =
  | { type: "init"; options: DesktopRuntimeOptions; restore?: string; cloudSession?: unknown }
  | { type: "set-cloud-session"; session: unknown }
  | { type: "count-active-generations" }
  | { type: "pause-worker" }
  | { type: "resume-worker" }
  | { type: "set-allow-local-byok"; enabled: boolean }
  | { type: "shutdown" };

const parentPort = (
  process as NodeJS.Process & {
    parentPort?: {
      on(event: "message", listener: (e: { data: HostMessage }) => void): void;
      postMessage(message: unknown): void;
    };
  }
).parentPort;

let runtime: DesktopRuntimeHandle | null = null;
const handleShutdown = createShutdownHandler(
  async () => {
    await runtime?.shutdown();
    parentPort?.postMessage({ type: "shutdown-complete" });
  },
  (code) => process.exit(code),
);

if (!parentPort) {
  console.error("[Desktop Backend] Must be launched inside an Electron utilityProcess");
  process.exit(1);
}

parentPort.on("message", async ({ data }) => {
  if (!data || typeof data !== "object") return;

  if (data.type === "init") {
    const pgdata = path.join(data.options.dataDir, "pgdata");
    try {
      const lock = acquireWorkspaceLock(data.options.dataDir);
      process.once("exit", () => lock.close());
      parentPort.postMessage({ type: "preparing-database" });
      if (data.restore) restoreDatabase(pgdata, data.restore);
      applyCloudSession(data.cloudSession);
      onDesktopAccountRejected(() => parentPort.postMessage({ type: "account-rejected" }));
      onDesktopBalanceSpent(() => parentPort.postMessage({ type: "balance-spent" }));
      runtime = await startDesktopRuntime(data.options);
      parentPort.postMessage({
        type: "ready",
        port: runtime.port,
        origin: runtime.origin,
        dataDir: runtime.dataDir,
        mediaDir: runtime.mediaDir,
      });
    } catch (error) {
      const message = error instanceof Error ? error.stack || error.message : String(error);
      console.error("[Desktop Backend] Startup failed:", message);
      let backup: string | undefined;
      if (error instanceof DatabaseOpenError) {
        try {
          backup = latestBackup(pgdata);
        } catch (e) {
          console.error(e);
        }
      }
      parentPort.postMessage({
        type: "error",
        message: error instanceof Error ? error.message : message,
        backup,
      });
      setTimeout(() => process.exit(1), 1000);
    }
    return;
  }

  if (data.type === "pause-worker") {
    await runtime?.pauseWorker().catch((err) => {
      console.error("[Desktop Backend] Failed to pause worker:", err);
    });
    parentPort.postMessage({ type: "worker-paused" });
    return;
  }

  if (data.type === "resume-worker") {
    runtime?.resumeWorker();
    parentPort.postMessage({ type: "worker-resumed" });
    return;
  }

  if (data.type === "set-allow-local-byok") {
    process.env.ALLOW_LOCAL_BYOK_URLS = data.enabled ? "true" : "false";
    parentPort.postMessage({ type: "allow-local-byok-updated", enabled: data.enabled });
    return;
  }

  if (data.type === "set-cloud-session") {
    applyCloudSession(data.session);
    return;
  }

  if (data.type === "count-active-generations") {
    const count = await countActiveGenerations().catch((error) => {
      console.error("[Desktop Backend] Failed to count generations:", error);
      return 0;
    });
    parentPort.postMessage({ type: "active-generations", count });
    return;
  }

  if (data.type === "shutdown") {
    await handleShutdown();
  }
});

process.on("SIGTERM", () => {
  void handleShutdown(true);
});
process.on("SIGINT", () => {
  void handleShutdown(true);
});
