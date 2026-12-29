import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { acquireWorkspaceLock } from "./workspace-lock";

it("excludes a second process until the owner dies, ignoring stale PID files", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berryon-lock-"));
  writeFileSync(path.join(dir, ".berryon-desktop.lock"), JSON.stringify({ pid: process.ppid }));
  const child = spawn(process.execPath, [
    "--input-type=module",
    "-e",
    `
 import { acquireWorkspaceLock } from "${new URL("./workspace-lock.ts", import.meta.url)}";
 globalThis.lock = acquireWorkspaceLock(process.argv[1]);
 console.log("locked");
 setInterval(()=>{},1000);
 `,
    dir,
  ]);
  try {
    await once(child.stdout, "data");
    expect(() => acquireWorkspaceLock(path.join(dir, "."))).toThrow(/already open/);
    const exit = once(child, "exit");
    child.kill("SIGKILL");
    await exit;
    acquireWorkspaceLock(dir).close();
  } finally {
    child.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
