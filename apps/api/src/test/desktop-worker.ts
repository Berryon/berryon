import path from "node:path";
import { MockAgent, setGlobalDispatcher } from "undici";
import { startDesktopRuntime } from "../desktop-runtime";

const FLOW_SWEEP_MS = 2500;
const every = globalThis.setInterval;
globalThis.setInterval = Object.assign(
  (run: () => void, ms?: number) => every(run, ms === FLOW_SWEEP_MS ? 100 : ms),
  every,
);

const local = new MockAgent();
local.disableNetConnect();
local.enableNetConnect(/^127\.0\.0\.1:/);
setGlobalDispatcher(local);

const originalFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === "audio.example.org") return originalFetch(`${process.argv[4]}/audio`, init);
  if (url.hostname === "queue.fal.run" || url.hostname === "rest.fal.ai")
    return originalFetch(`${process.argv[4]}/fal${url.pathname}${url.search}`, init);
  return originalFetch(input, init);
};

const runtime = await startDesktopRuntime({
  dataDir: process.argv[2],
  migrationsFolder: path.resolve(import.meta.dirname, "../../drizzle"),
  preferredPort: 0,
  betterAuthSecret: "desktop-worker-test-auth-secret-12345678",
  byokEncryptionKey: "desktop-worker-test-byok-secret-12345678",
  desktopAuthToken: process.argv[3],
  allowLocalByokUrls: true,
  enableWorker: true,
});

const now = Date.now;
process.on("disconnect", () => process.exit());
process.on("message", async (command) => {
  if (command === "asleep" || command === "awake") {
    Date.now = command === "asleep" ? () => now() + 15 * 60_000 : now;
    process.send?.(command);
  } else if (typeof command === "string" && command.startsWith("due:")) {
    const { db } = await import("../db");
    const { generationTasks } = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const [task] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, command.slice(4)));
    const delay = task.nextAttemptAt!.getTime() - task.updatedAt.getTime();
    await db
      .update(generationTasks)
      .set({ nextAttemptAt: null })
      .where(eq(generationTasks.id, task.id));
    process.send?.(delay);
  } else if (command === "advance-flow") {
    const { advanceFlowRun } = await import("../lib/flow-runs");
    let admitted: string | undefined;
    const advanced = await advanceFlowRun((point, id) => {
      if (point === "admitted") admitted = id;
    });
    process.send?.(admitted ?? advanced);
  } else if (command === "interrupt-flow") {
    const { advanceFlowRun } = await import("../lib/flow-runs");
    await advanceFlowRun((point) => {
      if (point === "prepared") process.exit(42);
    });
    process.exit(43);
  } else if (command === "pause-idle") {
    await runtime.pauseWorker();
    process.send?.("paused");
  } else if (command === "pause") {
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
