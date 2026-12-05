import type { Server } from "node:http";

export function installShutdownHandlers(server: Server, gracePeriodMs = 30_000): void {
  let stopping = false;

  const shutdown = (signal: NodeJS.Signals) => {
    if (stopping) return;
    stopping = true;
    console.info("media_processor_shutdown_started", { signal });

    // Node is PID 1 in the Container. Explicit handlers are required for SIGTERM
    // to exit, and a deadline keeps a stuck request from accruing idle charges.
    const deadline = setTimeout(() => {
      console.error("media_processor_shutdown_timeout", { gracePeriodMs });
      process.exit(1);
    }, gracePeriodMs);
    deadline.unref();

    server.close((error) => {
      clearTimeout(deadline);
      if (error) {
        console.error("media_processor_shutdown_failed", error);
        process.exit(1);
      }
      console.info("media_processor_shutdown_completed");
      process.exit(0);
    });
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
