import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { launchBackendProcess, RestoreDeclined } from "./backend-manager";

const fork = vi.hoisted(() => vi.fn());
vi.mock("electron", () => ({ app: { isPackaged: false }, utilityProcess: { fork } }));
const dirs: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function setup() {
  const logsDir = mkdtempSync(path.join(tmpdir(), "berryon-manager-"));
  dirs.push(logsDir);
  const child = Object.assign(new EventEmitter(), {
    postMessage: vi.fn(),
    kill: vi.fn(() => child.emit("exit", 1)),
  });
  fork.mockReturnValue(child);
  const options = {
    dataDir: logsDir,
    betterAuthSecret: "",
    byokEncryptionKey: "",
    desktopAuthToken: "",
  };
  const params = {
    options,
    logsDir,
    onUnexpectedExit: vi.fn(),
    confirmRestore: vi.fn(async () => false),
  };
  return { params, child };
}
it("allows long upgrades and never waits for an already exited backend", async () => {
  vi.useFakeTimers();
  const { params, child } = setup();
  const pending = launchBackendProcess(params);
  child.emit("message", { type: "preparing-database" });
  vi.advanceTimersByTime(120000);
  expect(child.kill).not.toHaveBeenCalled();
  child.emit("message", { type: "ready" });
  const backend = await pending;
  child.emit("exit", 1);
  expect(params.onUnexpectedExit).toHaveBeenCalledWith(1);
  await backend.shutdown();
  expect(child.postMessage).toHaveBeenCalledTimes(1);
});
it.each([true, false])(
  "requires explicit approval to restart with a backup (%s)",
  async (approve) => {
    const { params, child } = setup();
    params.confirmRestore.mockResolvedValue(approve);
    const pending = launchBackendProcess(params);
    const next = setup().child;
    child.emit("message", {
      type: "error",
      message: "damaged",
      backup: "1750000000000-startup-name",
    });
    if (approve) {
      await vi.waitFor(() =>
        expect(next.postMessage).toHaveBeenCalledWith(
          expect.objectContaining({ restore: "1750000000000-startup-name" }),
        ),
      );
      next.emit("message", { type: "ready" });
      await pending;
      next.emit("exit", 0);
    } else {
      await expect(pending).rejects.toThrow(RestoreDeclined);
      expect(next.postMessage).not.toHaveBeenCalled();
    }
    expect(params.confirmRestore).toHaveBeenCalledOnce();
  },
);

it("waits for the backend to apply the local endpoint setting and cleans up after itself", async () => {
  vi.useFakeTimers();
  const { params, child } = setup();
  const pending = launchBackendProcess(params);
  child.emit("message", { type: "ready" });
  const backend = await pending;
  const listeners = child.listenerCount("message");

  const applied = vi.fn();
  const update = backend.setAllowLocalByok(true).then(applied);
  await vi.advanceTimersByTimeAsync(100);
  expect(applied).not.toHaveBeenCalled();
  child.emit("message", { type: "allow-local-byok-updated", enabled: true });
  await update;

  const paused = backend.pauseWorker();
  await vi.advanceTimersByTimeAsync(10_000);
  await paused;
  expect(child.listenerCount("message")).toBe(listeners);
  child.emit("exit", 0);
});

it("hands the Cloud session to the backend at start and on change", async () => {
  vi.useFakeTimers();
  const { params, child } = setup();
  const session = {
    apiOrigin: "https://api.berryon.ai",
    token: "abc",
    accountId: "user",
    aiSource: "cloud" as const,
    appVersion: "1.0.0",
  };
  const onAccountRejected = vi.fn();
  const onBalanceSpent = vi.fn();
  const pending = launchBackendProcess({
    ...params,
    cloudSession: session,
    onAccountRejected,
    onBalanceSpent,
  });
  expect(child.postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ type: "init", cloudSession: session }),
  );
  child.emit("message", { type: "ready" });
  const backend = await pending;
  child.emit("message", { type: "account-rejected" });
  expect(onAccountRejected).toHaveBeenCalledOnce();
  child.emit("message", { type: "balance-spent" });
  expect(onBalanceSpent).toHaveBeenCalledOnce();
  backend.setCloudSession(null);
  expect(child.postMessage).toHaveBeenLastCalledWith({ type: "set-cloud-session", session: null });

  const count = backend.countActiveGenerations();
  child.emit("message", { type: "active-generations", count: 2 });
  expect(await count).toBe(2);
  const silent = backend.countActiveGenerations();
  await vi.advanceTimersByTimeAsync(2000);
  expect(await silent).toBe(0);

  child.emit("exit", 0);
  child.postMessage.mockClear();
  backend.setCloudSession(session);
  expect(child.postMessage).not.toHaveBeenCalled();
});
