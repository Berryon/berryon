import { MockAgent, setGlobalDispatcher } from "undici";
import { startDesktopRuntime } from "../desktop-runtime";

const local = new MockAgent();
local.disableNetConnect();
local.enableNetConnect(/^127\.0\.0\.1:/);
setGlobalDispatcher(local);

const runtime = await startDesktopRuntime({
  dataDir: process.argv[2],
  preferredPort: 0,
  betterAuthSecret: "desktop-worker-test-auth-secret-12345678",
  byokEncryptionKey: "desktop-worker-test-byok-secret-12345678",
  desktopAuthToken: process.argv[3],
  allowLocalByokUrls: true,
  enableWorker: true,
});

process.on("disconnect", () => process.exit());
process.on("message", async (command) => {
  if (command === "pause") {
    const drained = runtime.pauseWorker();
    process.send?.("pausing");
    await drained;
    process.send?.("paused");
  } else if (command === "resume") {
    runtime.resumeWorker();
    process.send?.("resumed");
  } else if (command === "shutdown") {
    await runtime.shutdown();
    process.exit(0);
  }
});
process.send?.(runtime.origin);
