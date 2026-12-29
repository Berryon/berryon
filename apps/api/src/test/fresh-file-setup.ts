import { Hono } from "hono";
import { afterAll, vi } from "vitest";

type Worker = {
  globals: PropertyDescriptorMap;
  env: NodeJS.ProcessEnv;
  envValues: NodeJS.ProcessEnv;
  intervals: Set<unknown>;
};
type SentryPatchedHono = { __sentryRouteHook__?: { getPendingSubApps(): Set<unknown> } };
type VitestGlobals = { __apiTestWorker?: Worker; __vitest_mocker__?: { reset(): void } };

const scope = globalThis as typeof globalThis & VitestGlobals;
const mocker = scope.__vitest_mocker__;
if (!mocker) throw new Error("Vitest no longer exposes its mocker; module mocks would leak");

function startWorker(): Worker {
  const intervals = new Set<unknown>();
  const { setInterval } = globalThis;
  const trackedSetInterval = (...args: Parameters<typeof setInterval>) => {
    const timer = setInterval(...args);
    intervals.add(timer);
    return timer;
  };
  globalThis.setInterval = Object.assign(trackedSetInterval, setInterval);
  const globals = Object.getOwnPropertyDescriptors(globalThis);
  return { globals, env: process.env, envValues: { ...process.env }, intervals };
}

function restoreWorker({ globals, env, envValues, intervals }: Worker) {
  for (const timer of intervals) clearInterval(timer as NodeJS.Timeout);
  intervals.clear();
  (Hono.prototype as SentryPatchedHono).__sentryRouteHook__?.getPendingSubApps().clear();
  for (const [key, original] of Object.entries(globals)) {
    const current = Object.getOwnPropertyDescriptor(globalThis, key);
    if (key.startsWith("__vitest") || !original.configurable) continue;
    if (current?.value === original.value && current?.get === original.get) continue;
    Object.defineProperty(globalThis, key, original);
  }
  process.env = env;
  for (const key of Object.keys(env)) if (!(key in envValues)) delete env[key];
  Object.assign(env, envValues);
}

function forgetMocksFromEarlierFiles() {
  const { forEach } = Set.prototype;
  let registry: Set<unknown> | undefined;
  Set.prototype.forEach = function capture(this: Set<unknown>) {
    registry = this;
  };
  try {
    vi.clearAllMocks();
  } finally {
    Set.prototype.forEach = forEach;
  }
  if (!registry) throw new Error("Vitest changed its mock registry; mocks would pile up in memory");
  registry.clear();
}

function removeListenersAddedByThisFile() {
  const before = new Map(process.eventNames().map((name) => [name, process.rawListeners(name)]));
  afterAll(() => {
    for (const name of process.eventNames()) {
      for (const listener of process.rawListeners(name)) {
        if (before.get(name)?.includes(listener)) continue;
        process.removeListener(name, listener as (...args: unknown[]) => void);
      }
    }
  });
}

vi.useRealTimers();
vi.unstubAllGlobals();
vi.unstubAllEnvs();
mocker.reset();
forgetMocksFromEarlierFiles();
vi.resetModules();
if (scope.__apiTestWorker) restoreWorker(scope.__apiTestWorker);
else Object.defineProperty(scope, "__apiTestWorker", { value: startWorker() });
removeListenersAddedByThisFile();
