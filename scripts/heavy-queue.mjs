/** biome-ignore-all lint/suspicious/noUndeclaredEnvVars: These variables never affect Turbo task output. */
import { spawn } from "node:child_process";
import { createConnection, createServer } from "node:net";
import { constants } from "node:os";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

const HOST = "127.0.0.1";
const PORT = Number(process.env.BERRYON_QUEUE_PORT || 47615);
const MAX_WAIT_MS = Number(process.env.BERRYON_QUEUE_MAX_WAIT_MS || 10 * 60 * 1000);
const BANNER = "berryon-heavy-queue";
const NOOP = () => {};

const say = (message) => console.error(`[queue] ${message}`);
const seconds = (ms) => `${Math.round(ms / 1000)}s`;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function claim(label, port) {
  const waiting = new Set();
  const startedAt = Date.now();
  const server = createServer((socket) => {
    socket.on("error", NOOP);
    socket.on("close", () => waiting.delete(socket));
    socket.unref();
    const holder = { banner: BANNER, label, cwd: process.cwd(), startedAt, ahead: waiting.size };
    socket.write(`${JSON.stringify(holder)}\n`);
    waiting.add(socket);
  });
  return new Promise((done, fail) => {
    server.once("error", (error) => (error.code === "EADDRINUSE" ? done(null) : fail(error)));
    server.listen({ host: HOST, port, exclusive: true }, () => {
      server.unref();
      done(() => {
        server.close();
        for (const socket of waiting) socket.destroy();
      });
    });
  });
}

function waitForHolder(port, timeoutMs, signal, onHolder) {
  return new Promise((done) => {
    const socket = createConnection({ host: HOST, port });
    let holder;
    let text = "";
    const finish = (result) => {
      clearTimeout(deadline);
      clearTimeout(silent);
      signal.removeEventListener("abort", finish);
      socket.destroy();
      done(result);
    };
    const deadline = setTimeout(() => finish({ timedOut: true }), timeoutMs);
    const silent = setTimeout(() => finish({ foreign: true }), 3000);
    signal.addEventListener("abort", finish);
    socket.on("error", NOOP);
    socket.on("close", () => finish({ ahead: holder?.ahead ?? 0 }));
    socket.on("data", (chunk) => {
      if (holder) return;
      text += chunk;
      if (!text.includes("\n")) return;
      try {
        holder = JSON.parse(text);
      } catch {}
      if (holder?.banner !== BANNER) return finish({ foreign: true });
      clearTimeout(silent);
      onHolder(holder);
    });
  });
}

function hold(release = NOOP) {
  process.env.BERRYON_HEAVY_SLOT = "1";
  return () => {
    delete process.env.BERRYON_HEAVY_SLOT;
    release();
  };
}

export async function enterHeavyQueue(label) {
  if (process.env.BERRYON_HEAVY_SLOT || process.env.BERRYON_QUEUE === "off") return NOOP;
  const started = Date.now();
  const announced = new Set();
  while (true) {
    const fullWaits = Math.floor((Date.now() - started) / MAX_WAIT_MS);
    const openSlots = Array.from({ length: 1 + fullWaits }, (_, slot) => PORT + slot);
    let release;
    try {
      for (const port of openSlots) {
        release = await claim(label, port);
        if (release) break;
      }
    } catch (error) {
      say(`Unavailable (${error.code}); running without waiting.`);
      return hold();
    }
    if (release) {
      if (announced.size) say(`Starting ${label} after ${seconds(Date.now() - started)}.`);
      return hold(release);
    }
    const remaining = MAX_WAIT_MS * (1 + fullWaits) - (Date.now() - started);
    const settled = new AbortController();
    const onHolder = (holder) => {
      const key = `${holder.cwd}:${holder.startedAt}`;
      if (announced.has(key)) return;
      announced.add(key);
      const running = seconds(Date.now() - holder.startedAt);
      say(`Waiting for ${holder.label} in ${holder.cwd} (running ${running}).`);
      say(`${label} starts by itself. Another slot opens every ${seconds(MAX_WAIT_MS)}.`);
    };
    const result = await Promise.race(
      openSlots.map((port) =>
        waitForHolder(port, Math.max(0, remaining), settled.signal, onHolder),
      ),
    );
    settled.abort();
    if (result.timedOut) {
      say(`Still busy after ${seconds(Date.now() - started)}; opening another slot.`);
      continue;
    }
    if (result.foreign) {
      say(`A port from ${PORT} belongs to another program; running without waiting.`);
      return hold();
    }
    if (result.ahead > 0) await sleep(50 + result.ahead * 150);
  }
}

export function needsShell(command, platform = process.platform) {
  return platform === "win32" && !/\.exe$/i.test(command);
}

async function main([command, ...args]) {
  if (!command) throw new Error("Usage: node scripts/heavy-queue.mjs <command> [args...]");
  const label = [basename(command), ...args].join(" ").replace(/\s+/g, " ").slice(0, 60);
  const release = await enterHeavyQueue(label);
  const child = spawn(command, args, { stdio: "inherit", shell: needsShell(command) });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  child.on("error", (error) => {
    console.error(error.message);
    process.exit(127);
  });
  child.on("close", (code, signal) => {
    release();
    process.exit(code ?? 128 + constants.signals[signal]);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
}
