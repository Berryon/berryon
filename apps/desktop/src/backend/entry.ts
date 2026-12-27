import type { DesktopRuntimeHandle, DesktopRuntimeOptions } from "@repo/api/desktop-runtime";
import { startDesktopRuntime } from "@repo/api/desktop-runtime";

type HostMessage =
  | { type: "init"; options: DesktopRuntimeOptions }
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
let shuttingDown = false;

async function handleShutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    if (runtime) {
      await runtime.shutdown();
      runtime = null;
    }
    parentPort?.postMessage({ type: "shutdown-complete" });
  } catch (error) {
    console.error("[Desktop Backend] Shutdown error:", error);
  } finally {
    process.exit(0);
  }
}

if (!parentPort) {
  console.error("[Desktop Backend] Must be launched inside an Electron utilityProcess");
  process.exit(1);
}

parentPort.on("message", async ({ data }) => {
  if (!data || typeof data !== "object") return;

  if (data.type === "init") {
    try {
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
      parentPort.postMessage({ type: "error", message });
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

  if (data.type === "shutdown") {
    await handleShutdown();
  }
});

process.on("SIGTERM", () => {
  void handleShutdown();
});
process.on("SIGINT", () => {
  void handleShutdown();
});
