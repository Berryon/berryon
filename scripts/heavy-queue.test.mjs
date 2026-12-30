import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { needsShell } from "./heavy-queue.mjs";

const queue = resolve(import.meta.dirname, "heavy-queue.mjs");

async function freePort() {
  const server = createServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  await new Promise((done) => server.close(done));
  return port;
}

function setup(t, port) {
  const dir = mkdtempSync(join(tmpdir(), "heavy-queue-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const log = join(dir, "log");
  const env = { ...process.env, BERRYON_QUEUE_PORT: String(port) };
  delete env.BERRYON_HEAVY_SLOT;
  delete env.BERRYON_QUEUE;
  const run = (name, ms, { extraEnv = {}, prefix = [] } = {}) => {
    const body = `const fs = require("node:fs"); const add = (x) => fs.appendFileSync(${JSON.stringify(log)}, x);
add("${name}+ "); setTimeout(() => add("${name}- "), ${ms});`;
    const child = spawn(process.execPath, [queue, ...prefix, process.execPath, "-e", body], {
      env: { ...env, ...extraEnv },
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    const closed = new Promise((done) => child.on("close", (code) => done({ code, stderr })));
    return { child, closed, stderr: () => stderr };
  };
  const read = () => {
    try {
      return readFileSync(log, "utf8").trim();
    } catch {
      return "";
    }
  };
  return { run, read };
}

async function until(check) {
  for (let i = 0; i < 500; i += 1) {
    if (check()) return;
    await new Promise((done) => setTimeout(done, 20));
  }
  assert.fail("Timed out");
}

test("heavy commands run one at a time and say what they wait for", async (t) => {
  const { run, read } = setup(t, await freePort());
  const first = run("a", 400);
  await until(() => read() === "a+");
  const second = await run("b", 1).closed;
  await first.closed;
  assert.equal(read(), "a+ a- b+ b-");
  assert.match(second.stderr, /Waiting for .* in .*running/);
  assert.match(second.stderr, /Starting .* after/);
});

test("a killed holder frees the queue", async (t) => {
  const { run, read } = setup(t, await freePort());
  const first = run("a", 700);
  await until(() => read() === "a+");
  const second = run("b", 1);
  await until(() => second.stderr().includes("Waiting"));
  first.child.kill("SIGKILL");
  await second.closed;
  assert.match(read(), /^a\+ b\+/);
});

test("a nested heavy command does not wait for its own parent", async (t) => {
  const { run, read } = setup(t, await freePort());
  const { code, stderr } = await run("a", 1, { prefix: [process.execPath, queue] }).closed;
  assert.equal(code, 0);
  assert.equal(stderr, "");
  assert.equal(read(), "a+ a-");
});

test("waiting is bounded, and a foreign program on the port does not block", async (t) => {
  const port = await freePort();
  const { run, read } = setup(t, port);
  const first = run("a", 1500);
  await until(() => read() === "a+");
  const late = await run("b", 1, { extraEnv: { BERRYON_QUEUE_MAX_WAIT_MS: "200" } }).closed;
  assert.match(late.stderr, /Still busy/);
  assert.match(read(), /^a\+ b\+ b-/);
  await first.closed;

  const other = createServer((socket) => socket.end("HTTP/1.1 400 Bad Request\n\n"));
  await new Promise((done) => other.listen(port, "127.0.0.1", done));
  t.after(() => other.close());
  assert.match((await run("c", 1).closed).stderr, /belongs to another program/);
});

test("commands that waited the full time start one after another, not together", async (t) => {
  const { run, read } = setup(t, await freePort());
  const holder = run("a", 60_000);
  await until(() => read() === "a+");
  const extraEnv = { BERRYON_QUEUE_MAX_WAIT_MS: "1500" };
  await Promise.all(["b", "c"].map((name) => run(name, 500, { extraEnv }).closed));
  holder.child.kill("SIGTERM");
  await holder.closed;
  assert.match(read(), /^a\+ (?:b\+ b- c\+ c-|c\+ c- b\+ b-)$/);
});

test("the command's exit code is kept", async () => {
  const port = String(await freePort());
  const child = spawn(process.execPath, [queue, process.execPath, "-e", "process.exit(3)"], {
    env: { ...process.env, BERRYON_QUEUE_PORT: port },
  });
  assert.equal(await new Promise((done) => child.on("close", done)), 3);
});

test("only package commands on Windows go through a shell", () => {
  assert.equal(needsShell("react-router", "win32"), true);
  assert.equal(needsShell("C:\\node\\node.exe", "win32"), false);
  assert.equal(needsShell("react-router", "darwin"), false);
});
