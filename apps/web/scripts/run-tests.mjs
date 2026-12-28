#!/usr/bin/env node
/**
 * Pure Node and shared-DOM files load together with --test-isolation=none. Files stubbing globals,
 * timers or i18n go through run-serial-tests.mjs: one process, one file at a time, with fresh project
 * modules and restored globals. A file that still leaks belongs in ISOLATED_FILES (own process).
 */
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import { join, relative, resolve } from "node:path";

const WEB_ROOT = resolve(import.meta.dirname, "..");

const SERIAL_CONTENT_PATTERN =
  /changeLanguage|i18next\.init|mock\.timers|mock\.method|createServer|\bglobalThis\b|\bprocess\.env\b|happy-dom|HTMLMediaElement\.prototype/;

const ISOLATED_FILES = new Set(["src/lib/dom-test-setup.test.ts"]);

const ISOLATED_PATH_PATTERN = /^(?:src\/i18n\/)/;
const DOM_CONTENT_PATTERN = /installDomTestGlobals/;

function discoverTestFiles(root = WEB_ROOT) {
  const results = [];
  const walk = (dir) => {
    const abs = join(root, dir);
    if (!existsSync(abs)) return;
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(rel);
      else if (/\.test\.tsx?$/.test(entry.name)) results.push(rel);
    }
  };
  walk("src");
  walk("marketing");
  return results.sort();
}

function classifyFile(relPath) {
  if (ISOLATED_FILES.has(relPath) || ISOLATED_PATH_PATTERN.test(relPath)) return "isolated";
  const content = readFileSync(join(WEB_ROOT, relPath), "utf8");
  const serial = SERIAL_CONTENT_PATTERN.test(content);
  if (DOM_CONTENT_PATTERN.test(content)) return serial ? "serial-dom" : "dom";
  return serial ? "serial-node" : "pure";
}

function shardFiles(files, count) {
  if (!files.length) return [];
  const shardCount = Math.min(count, files.length);
  const buckets = Array.from({ length: shardCount }, () => []);
  for (let i = 0; i < files.length; i += 1) {
    buckets[i % shardCount].push(files[i]);
  }
  return buckets;
}

function runNodeTest(label, extraArgs, files, extraEnv = {}, serial = false) {
  if (!files.length) return Promise.resolve({ label, code: 0, ms: 0, stdout: "", stderr: "" });
  const started = Date.now();
  return new Promise((resolvePromise) => {
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        "--import",
        "./scripts/css-stub-register.mjs",
        ...extraArgs,
        "--test-force-exit",
        "--test-reporter=dot",
        ...(serial ? ["scripts/run-serial-tests.mjs"] : ["--test"]),
        ...files,
      ],
      {
        cwd: WEB_ROOT,
        env: { ...process.env, ...extraEnv },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (code) => {
      resolvePromise({
        label,
        code: code ?? 1,
        ms: Date.now() - started,
        stdout,
        stderr,
      });
    });
  });
}

async function main() {
  const explicit = process.argv
    .slice(2)
    .filter((arg) => !arg.startsWith("-"))
    .map((file) => (file.startsWith(WEB_ROOT) ? relative(WEB_ROOT, file) : file));

  if (explicit.length) {
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        "--import",
        "./scripts/css-stub-register.mjs",
        "--test",
        "--test-force-exit",
        ...explicit,
      ],
      { cwd: WEB_ROOT, stdio: "inherit" },
    );
    child.on("close", (code) => {
      process.exitCode = code ?? 1;
    });
    return;
  }

  const all = discoverTestFiles();
  const lanes = { pure: [], dom: [], "serial-node": [], "serial-dom": [], isolated: [] };
  for (const file of all) lanes[classifyFile(file)].push(file);
  const { pure, dom, isolated } = lanes;

  const rawCpus = Number(process.env.WEB_TEST_CONCURRENCY) || os.availableParallelism();
  const cpus = Math.max(2, rawCpus);
  const pureShards = shardFiles(pure, Math.min(Math.max(2, Math.floor(cpus / 2)), 5));
  const domShards = shardFiles(dom, Math.min(Math.max(2, Math.floor(cpus / 3)), 4));
  const serialDomShards = shardFiles(lanes["serial-dom"], cpus >= 8 ? 2 : 1);
  const isolatedConcurrency = Math.max(2, Math.min(8, cpus));

  const started = Date.now();
  console.log(
    `[web:test] ${all.length} files (${pure.length} pure x${pureShards.length}, ${dom.length} shared-dom x${domShards.length}, ${lanes["serial-node"].length} serial x1, ${lanes["serial-dom"].length} serial-dom x${serialDomShards.length}, ${isolated.length} isolated @${isolatedConcurrency})`,
  );

  const tasks = [
    ...pureShards.map((bucket, idx) =>
      runNodeTest(`pure-${idx + 1}(${bucket.length})`, ["--test-isolation=none"], bucket),
    ),
    ...domShards.map((bucket, idx) =>
      runNodeTest(
        `dom-${idx + 1}(${bucket.length})`,
        ["--import", "./scripts/dom-preload.mjs", "--test-isolation=none"],
        bucket,
        {
          BERRYON_SHARED_DOM: "1",
        },
      ),
    ),
    runNodeTest(`serial-node(${lanes["serial-node"].length})`, [], lanes["serial-node"], {}, true),
    ...serialDomShards.map((bucket, idx) =>
      runNodeTest(
        `serial-dom-${idx + 1}(${bucket.length})`,
        ["--import", "./scripts/dom-preload.mjs"],
        bucket,
        { BERRYON_SHARED_DOM: "1" },
        true,
      ),
    ),
    ...(isolated.length
      ? [
          runNodeTest(
            `isolated(${isolated.length})`,
            [`--test-concurrency=${isolatedConcurrency}`],
            isolated,
          ),
        ]
      : []),
  ];

  const results = await Promise.all(tasks);
  const failed = results.filter((r) => r.code !== 0);
  const totalSec = ((Date.now() - started) / 1000).toFixed(1);

  for (const r of results) {
    const status = r.code === 0 ? "✓" : "✖";
    console.log(`  ${status} ${r.label} (${(r.ms / 1000).toFixed(1)}s)`);
  }

  if (failed.length) {
    for (const r of failed) {
      console.error(`\n--- Failed batch: ${r.label} (exit ${r.code}) ---`);
      if (r.stdout.trim()) console.error(r.stdout.trim().slice(-4000));
      if (r.stderr.trim()) console.error(r.stderr.trim().slice(-2000));
    }
    process.exitCode = 1;
    return;
  }

  console.log(`✓ [web:test] all ${all.length} test files passed in ${totalSec}s`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
