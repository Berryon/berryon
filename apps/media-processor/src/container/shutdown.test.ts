import { spawn } from "node:child_process";
import { once } from "node:events";
import { afterEach, describe, expect, it } from "vitest";

const children: ReturnType<typeof spawn>[] = [];

afterEach(async () => {
  await Promise.all(
    children.splice(0).map(async (child) => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = once(child, "exit");
      child.kill("SIGKILL");
      await exited;
    }),
  );
});

async function startChild(gracePeriodMs = 5_000) {
  const moduleUrl = new URL("./shutdown.ts", import.meta.url).href;
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "--eval",
      `
        import { createServer } from "node:http";
        import { installShutdownHandlers } from ${JSON.stringify(moduleUrl)};
        const server = createServer((request, response) => {
          process.send("request-started");
          process.once("message", () => response.end("completed"));
        });
        installShutdownHandlers(server, ${gracePeriodMs});
        server.listen(0, "127.0.0.1", () => process.send(server.address().port));
      `,
    ],
    { stdio: ["ignore", "pipe", "pipe", "ipc"] },
  );
  children.push(child);
  let output = "";
  child.stdout?.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr?.on("data", (chunk) => {
    output += chunk;
  });
  const exited = once(child, "exit");
  const [port] = await Promise.race([
    once(child, "message"),
    exited.then(() => {
      throw new Error(`shutdown fixture exited before listening: ${output}`);
    }),
  ]);
  return { child, exited, url: `http://127.0.0.1:${port}`, output: () => output };
}

describe("container shutdown", () => {
  it.each(["SIGTERM", "SIGINT"] as const)("exits cleanly on %s when idle", async (signal) => {
    const { child, exited, output } = await startChild();
    child.kill(signal);
    expect(await exited).toEqual([0, null]);
    expect(output()).toContain("media_processor_shutdown_completed");
  });

  it("drains an active request before exiting, including repeated stop signals", async () => {
    const { child, exited, url, output } = await startChild();
    const started = once(child, "message");
    const response = fetch(url).then((result) => result.text());
    await started;
    const stopping = once(child.stdout!, "data");
    child.kill("SIGTERM");
    await stopping;
    child.kill("SIGTERM");
    child.send("finish-request");
    expect(await response).toBe("completed");
    expect(await exited).toEqual([0, null]);
    expect(output()).toContain("media_processor_shutdown_completed");
  });

  it("exits with a failure when a request does not drain before the deadline", async () => {
    const { child, exited, url, output } = await startChild(100);
    const started = once(child, "message");
    const response = fetch(url).catch(() => null);
    await started;
    child.kill("SIGTERM");
    expect(await exited).toEqual([1, null]);
    expect(await response).toBeNull();
    expect(output()).toContain("media_processor_shutdown_timeout");
  });
});
