#!/usr/bin/env node
/**
 * Pure Node and shared-DOM files load together with --test-isolation=none. Files stubbing globals,
 * timers or i18n go through run-serial-tests.mjs: one process, one file at a time, with fresh project
 * modules and restored globals. A file that still leaks belongs in ISOLATED_FILES (own process).
 */
import { spawn } from "node:child_process";
import { existsSync, globSync, readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import { join, relative, resolve } from "node:path";
import { enterHeavyQueue } from "../../../scripts/heavy-queue.mjs";

const QUEUE_FROM_FILE_COUNT = 50;
const EARLY_GC_FLAGS = ["--max-semi-space-size=8"];
const WEB_ROOT = resolve(import.meta.dirname, "..");
const related = process.argv.includes("--related");
const changedFiles = process.argv.slice(2).filter((arg) => !/^--(?:related|list)$/.test(arg));
const targets = related ? [] : process.argv.slice(2).filter((arg) => !arg.startsWith("-"));

const SERIAL_CONTENT_PATTERN =
  /changeLanguage|i18next\.init|mock\.timers|mock\.method|createServer|\bglobalThis\b|\bprocess\.env\b|happy-dom|HTMLMediaElement\.prototype/;

const ISOLATED_FILES = new Set(["src/lib/dom-test-setup.test.ts"]);

const ISOLATED_PATH_PATTERN = /^(?:src\/i18n\/)/;
const DOM_CONTENT_PATTERN = /installDomTestGlobals/;

function discoverTestFiles(dirs = ["src", "marketing"], root = WEB_ROOT) {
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
  for (const dir of dirs) walk(dir);
  return results.sort();
}

function resolveTargets(targets) {
  const files = new Set();
  for (const target of targets) {
    const path = resolve(WEB_ROOT, target);
    const matches = existsSync(path) ? [path] : globSync(target, { cwd: WEB_ROOT });
    const found = matches.flatMap((match) => {
      const rel = relative(WEB_ROOT, resolve(WEB_ROOT, match));
      return statSync(join(WEB_ROOT, rel)).isDirectory() ? discoverTestFiles([rel]) : [rel];
    });
    if (!found.length) throw new Error(`No web test files match ${target}`);
    for (const file of found) files.add(file);
  }
  return [...files].sort();
}

async function resolveRelated(changed) {
  const started = Date.now();
  const selection = await import("./related-tests.mjs").then(
    ({ selectRelatedTests }) => selectRelatedTests({ root: resolve(WEB_ROOT, "../.."), changed }),
    (error) => ({ all: true, reason: error.message }),
  );
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const all = discoverTestFiles();
  if (selection.all) {
    console.log(`[web:test] Running all ${all.length} test files: ${selection.reason}`);
    return all;
  }
  console.log(
    `[web:test] ${selection.length} of ${all.length} test files relate to ${changed.length} changed files (${seconds}s)`,
  );
  return selection;
}

function classifyFile(relPath) {
  if (ISOLATED_FILES.has(relPath) || ISOLATED_PATH_PATTERN.test(relPath)) return "isolated";
  const content = readFileSync(join(WEB_ROOT, relPath), "utf8");
  const serial = SERIAL_CONTENT_PATTERN.test(content);
  if (DOM_CONTENT_PATTERN.test(content)) return serial ? "serial-dom" : "dom";
  return serial ? "serial-node" : "pure";
}

function shardFiles(files, count, minimumPerShard) {
  if (!files.length) return [];
  const shardCount = Math.min(count, Math.ceil(files.length / minimumPerShard));
  const buckets = Array.from({ length: shardCount }, () => []);
  for (let i = 0; i < files.length; i += 1) {
    buckets[i % shardCount].push(files[i]);
  }
  return buckets;
}

function runNodeTest(label, extraArgs, files, extraEnv = {}, serial = false) {
  if (!files.length) return Promise.resolve({ label, files: 0, code: 0 });
  const started = Date.now();
  return new Promise((resolvePromise) => {
    const child = spawn(
      process.execPath,
      [
        ...EARLY_GC_FLAGS,
        "--import",
        "tsx",
        "--import",
        "./scripts/css-stub-register.mjs",
        ...extraArgs,
        "--test-force-exit",
        `--test-reporter=${targets.length ? "spec" : "dot"}`,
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
        files: files.length,
        code: code ?? 1,
        ms: Date.now() - started,
        stdout,
        stderr,
      });
    });
  });
}

async function main() {
  const all = related
    ? await resolveRelated(changedFiles)
    : targets.length
      ? resolveTargets(targets)
      : discoverTestFiles();
  if (process.argv.includes("--list")) {
    console.log(all.join("\n"));
    return;
  }
  if (related && !all.length) {
    console.log("✓ [web:test] no test files relate to the changed files");
    return;
  }
  const lanes = { pure: [], dom: [], "serial-node": [], "serial-dom": [], isolated: [] };
  for (const file of all) lanes[classifyFile(file)].push(file);
  const { pure, dom, isolated } = lanes;

  const rawCpus = Number(process.env.WEB_TEST_CONCURRENCY) || os.availableParallelism();
  const cpus = Math.max(2, rawCpus);
  const pureShards = shardFiles(pure, Math.min(Math.max(2, Math.floor(cpus / 2)), 5), 20);
  const domShards = shardFiles(dom, Math.min(Math.max(2, Math.floor(cpus / 3)), 4), 10);
  const domCpus = Math.min(cpus, os.availableParallelism());
  const serialDomShards = shardFiles(
    lanes["serial-dom"],
    Math.min(3, 1 + Math.floor(domCpus / 4)),
    15,
  );
  const isolatedConcurrency = Math.max(2, Math.min(8, cpus));

  if (all.length >= QUEUE_FROM_FILE_COUNT) await enterHeavyQueue(`${all.length} web test files`);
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

  const results = (await Promise.all(tasks)).filter((r) => r.files);
  if (targets.length) {
    for (const r of results.toSorted((a, b) => Number(a.code !== 0) - Number(b.code !== 0))) {
      console.log(`\n--- ${r.label} ---\n${r.stdout.trimEnd()}`);
      if (r.stderr.trim()) console.error(r.stderr.trimEnd());
    }
  }
  const failed = results.filter((r) => r.code !== 0);
  const totalSec = ((Date.now() - started) / 1000).toFixed(1);

  for (const r of results) {
    const status = r.code === 0 ? "✓" : "✖";
    console.log(`  ${status} ${r.label} (${(r.ms / 1000).toFixed(1)}s)`);
  }

  if (failed.length) {
    for (const r of targets.length ? [] : failed) {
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
  console.error(error.message);
  process.exitCode = 1;
});
