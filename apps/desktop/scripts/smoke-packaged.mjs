import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { checkPage } from "./smoke-page.mjs";

const START_TIMEOUT_MS = 45_000;
const requireAccount = process.env.BERRYON_DESKTOP_REQUIRE_ACCOUNT === "true";
const releaseDir = path.resolve(import.meta.dirname, "../release");
const executables = {
  darwin: ["mac-arm64", "mac"].map((dir) => `${dir}/Berryon.app/Contents/MacOS/Berryon`),
  win32: ["win-unpacked/Berryon.exe"],
  linux: ["linux-unpacked/berryon"],
}[process.platform];
const executable = executables
  ?.map((file) => path.join(releaseDir, file))
  .find((file) => existsSync(file));
if (!executable) throw new Error(`No packaged app found in ${releaseDir}`);

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const userData = mkdtempSync(path.join(tmpdir(), "berryon-smoke-"));
const appPort = await freePort();
const debugPort = await freePort();
writeFileSync(
  path.join(userData, "desktop-config.json"),
  JSON.stringify({ preferredPort: appPort }),
);

let output = "";
const child = spawn(
  executable,
  [
    `--user-data-dir=${userData}`,
    `--remote-debugging-port=${debugPort}`,
    "--use-mock-keychain",
    ...(process.platform === "linux" ? ["--no-sandbox"] : []),
  ],
  {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, BERRYON_DESKTOP_REQUIRE_ACCOUNT: String(!requireAccount) },
  },
);
const exited = new Promise((resolve) => {
  child.once("error", (error) => {
    output += String(error);
    resolve();
  });
  child.once("exit", resolve);
});
for (const stream of [child.stdout, child.stderr]) {
  stream.on("data", (chunk) => {
    output += chunk;
  });
}

const isRunning = () => child.exitCode === null && child.signalCode === null;

async function probe() {
  try {
    const health = await fetch(`http://127.0.0.1:${appPort}/__health`);
    const pages = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json());
    const page = pages.find(
      ({ type, url }) => type === "page" && url.startsWith(`http://127.0.0.1:${appPort}/`),
    );
    return health.status === 403 &&
      page?.webSocketDebuggerUrl &&
      (await checkPage(page.webSocketDebuggerUrl, requireAccount))
      ? page
      : null;
  } catch {
    return null;
  }
}

try {
  const startedAt = Date.now();
  let page = null;
  while (!page && isRunning() && Date.now() - startedAt < START_TIMEOUT_MS) {
    page = await probe();
    if (!page) await sleep(250);
  }
  if (!page)
    throw new Error(`Packaged app did not render a signed-in workspace.\n${output.slice(-8000)}`);
  console.log(`[desktop:smoke] "${page.title}" at ${page.url} in ${Date.now() - startedAt} ms`);
} finally {
  if (isRunning()) {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
    } else {
      child.kill("SIGTERM");
      await Promise.race([exited, sleep(15_000, undefined, { ref: false })]);
      if (isRunning()) child.kill("SIGKILL");
    }
    await exited;
  }
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
}
