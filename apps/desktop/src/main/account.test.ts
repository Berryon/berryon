import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CloudSession } from "../shared/cloud-session";
import type { DesktopAccountState } from "../shared/types";
import { type FakeCloud, nodeFetch, startFakeCloud } from "../test/fake-cloud";
import { createAccountManager, OFFLINE_LIMIT_MS } from "./account";
import { createAccountClient } from "./account-client";
import { connectAccount } from "./account-sign-in";
import { loadDesktopConfig, saveDesktopConfig } from "./config";
import { clearAccountCredential, loadAccountCredential, saveAccountCredential } from "./secrets";

const DAY = 24 * 60 * 60_000;
const storage = {
  isEncryptionAvailable: () => true,
  encryptString: (plain: string) => Buffer.from(plain).reverse(),
  decryptString: (data: Buffer) => Buffer.from(data).reverse().toString(),
};

let cloud: FakeCloud;
let dir: string;
let now: number;
let uptime: number;
const logs: unknown[][] = [];

beforeEach(async () => {
  cloud = await startFakeCloud();
  dir = mkdtempSync(path.join(tmpdir(), "berryon-account-"));
  now = Date.UTC(2026, 5, 1);
  uptime = 0;
  logs.length = 0;
  for (const method of ["log", "warn", "error"] as const)
    vi.spyOn(console, method).mockImplementation((...args) => void logs.push(args));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await cloud.close();
  rmSync(dir, { recursive: true, force: true });
});

function advance(ms: number) {
  now += ms;
  uptime += ms;
}

function launch(
  options: { respond?: (url: string) => string | null; active?: number; required?: boolean } = {},
) {
  const states: DesktopAccountState[] = [];
  const sessions: Array<CloudSession | null> = [];
  const opened: string[] = [];
  const confirmSignOut = vi.fn(async () => true);
  const respond = options.respond ?? ((url: string) => cloud.approve(url));
  let config = loadDesktopConfig(dir);
  const client = createAccountClient({
    apiOrigin: cloud.origin,
    appVersion: "1.0.0",
    fetch: nodeFetch,
  });
  const manager = createAccountManager({
    required: options.required ?? true,
    webOrigin: cloud.origin,
    apiOrigin: cloud.origin,
    appVersion: "1.0.0",
    client,
    connect: (signal, discard) =>
      connectAccount({
        webOrigin: cloud.origin,
        deviceName: "Mac",
        platform: "darwin",
        locale: "en",
        signal,
        discard,
        exchange: client.exchange,
        async openExternal(url) {
          opened.push(url);
          const callback = respond(url);
          if (callback) void fetch(callback).catch(() => undefined);
        },
      }),
    credentials: {
      load: () => loadAccountCredential(dir, storage),
      save: (credential) => saveAccountCredential(dir, storage, credential),
      clear: () => clearAccountCredential(dir),
    },
    settings: {
      read: () => config,
      write(patch) {
        config = { ...config, ...patch };
        saveDesktopConfig(dir, config);
      },
    },
    now: () => now,
    monotonic: () => uptime,
    openExternal: async (url) => void opened.push(url),
    activeGenerations: async () => options.active ?? 0,
    confirmSignOut,
    onState: (state) => states.push(state),
    onSession: (session) => sessions.push(session),
  });
  manager.start();
  return { manager, states, sessions, opened, confirmSignOut };
}

async function signedIn() {
  const app = launch();
  await app.manager.signIn();
  await app.manager.refresh();
  return app;
}

it("signs in, loads the balance and gives the session only to the backend", async () => {
  const { manager, states, sessions } = await signedIn();
  expect(states.map((state) => state.status)).toEqual([
    "signed_out",
    "connecting",
    "signed_in",
    "signed_in",
  ]);
  expect(states[2]?.balanceMicroUsd).toBeNull();
  expect(manager.getState()).toEqual({
    required: true,
    status: "signed_in",
    user: { id: "user-a", name: "Test User", email: "test@example.com", image: null },
    balanceMicroUsd: 5_000_000,
    offline: false,
    aiSource: null,
    aiSourcePrompted: false,
    error: null,
  });
  const [token] = cloud.tokens;
  expect(sessions.shift()).toMatchObject({ token: null, accountId: null, aiSource: null });
  expect(sessions).toEqual([
    { apiOrigin: cloud.origin, token, accountId: "user-a", aiSource: null, appVersion: "1.0.0" },
  ]);
  manager.setAiSource("cloud");
  expect(sessions.at(-1)?.aiSource).toBe("cloud");

  cloud.failure = { status: 500 };
  await manager.refresh();
  await manager.signOut();
  expect(JSON.stringify([states, manager.getState(), logs])).not.toContain("secret-");
  for (const { route } of cloud.requests) expect(route).not.toContain("secret-");
  for (const file of readdirSync(dir))
    expect(readFileSync(path.join(dir, file), "utf8")).not.toContain(token);
});

it("runs one attempt at a time and can retry right after a cancel", async () => {
  const answers = [() => null, (url: string) => cloud.approve(url)];
  const app = launch({ respond: (url) => answers.shift()?.(url) ?? null });
  const first = app.manager.signIn();
  void app.manager.signIn();
  await vi.waitFor(() => expect(app.opened).toHaveLength(1));
  await app.manager.cancelSignIn();
  expect(app.manager.getState()).toMatchObject({ status: "signed_out", error: null });
  await app.manager.signIn();
  await first;
  expect(app.manager.getState().status).toBe("signed_in");
  expect(app.opened).toHaveLength(2);
});

it("shows a denied sign-in and clears the error on the next attempt", async () => {
  const { manager, states } = launch({ respond: (url) => cloud.deny(url) });
  await manager.signIn();
  expect(manager.getState()).toMatchObject({ status: "signed_out", error: "denied" });
  states.length = 0;
  await manager.signIn();
  expect(states[0]).toMatchObject({ status: "connecting", error: null });
});

it.each([
  [401, "DESKTOP_TOKEN_INVALID"],
  [403, "ACCOUNT_BLOCKED"],
])("signs out on a definite rejection %s %s", async (status, code) => {
  const { manager, sessions } = await signedIn();
  manager.setAiSource("cloud");
  cloud.failure = { status, code };
  await manager.refresh();
  expect(manager.getState()).toMatchObject({
    status: "signed_out",
    user: null,
    balanceMicroUsd: null,
    aiSource: null,
    aiSourcePrompted: true,
  });
  expect(sessions.at(-1)).toMatchObject({ token: null, accountId: null });
  expect(launch().manager.getState().status).toBe("signed_out");
});

it.each([[500], [503], [401], [403], [404], [429]])(
  "keeps the account when the reply is only %s",
  async (status) => {
    const { manager } = await signedIn();
    cloud.failure = { status };
    await manager.refresh();
    expect(manager.getState()).toMatchObject({ status: "signed_in", offline: true });
    cloud.failure = null;
    manager.tick();
    await manager.refresh();
    expect(manager.getState().offline).toBe(false);
  },
);

it("reports an outdated client without signing out", async () => {
  const { manager } = await signedIn();
  cloud.failure = { status: 426, code: "CLIENT_OUTDATED" };
  await manager.refresh();
  expect(manager.getState()).toMatchObject({ status: "signed_in", error: "client_outdated" });
});

it("starts offline for 30 days, then asks for a check and recovers online", async () => {
  await signedIn();
  cloud.failure = { status: 503 };
  now += OFFLINE_LIMIT_MS - DAY;
  const app = launch();
  expect(app.manager.getState()).toMatchObject({
    status: "signed_in",
    balanceMicroUsd: null,
    user: { id: "user-a" },
  });
  await app.manager.refresh();
  expect(app.manager.getState()).toMatchObject({ status: "signed_in", offline: true });

  advance(DAY);
  app.manager.tick();
  expect(app.manager.getState().status).toBe("verification_required");
  await app.manager.refresh();

  const late = launch();
  expect(late.manager.getState().status).toBe("loading");
  await late.manager.refresh();
  expect(late.manager.getState().status).toBe("verification_required");
  cloud.failure = null;
  await late.manager.refresh();
  expect(late.manager.getState()).toMatchObject({ status: "signed_in", offline: false });
});

it("does not extend the offline period when the clock moves backwards", async () => {
  await signedIn();
  cloud.failure = { status: 503 };
  now += OFFLINE_LIMIT_MS - DAY;
  launch();
  now -= 20 * DAY;
  const { manager } = launch();
  await manager.refresh();
  expect(manager.getState().status).toBe("signed_in");
  uptime += DAY;
  expect(manager.getState().status).toBe("verification_required");
});

it("signs in again as another account and revokes the previous token", async () => {
  const { manager } = await signedIn();
  manager.setAiSource("cloud");
  const [previous] = cloud.tokens;
  cloud.failure = { status: 503 };
  advance(OFFLINE_LIMIT_MS);
  await manager.refresh();
  cloud.failure = null;
  cloud.userId = "user-b";
  await manager.signIn();
  expect(manager.getState()).toMatchObject({
    status: "signed_in",
    user: { id: "user-b" },
    aiSource: null,
  });
  await vi.waitFor(() => expect(cloud.tokens.has(previous ?? "")).toBe(false));
});

it("asks before signing out of running work and always clears this computer", async () => {
  await signedIn();
  const { manager, confirmSignOut, sessions } = launch({ active: 2 });
  await manager.refresh();
  manager.setAiSource("byok");
  confirmSignOut.mockResolvedValueOnce(false);
  await manager.signOut();
  expect(manager.getState().status).toBe("signed_in");
  await manager.signOut();
  expect(cloud.tokens.size).toBe(0);
  expect(manager.getState()).toMatchObject({ status: "signed_out", aiSource: "byok" });

  await manager.signIn();
  await cloud.close();
  await manager.signOut();
  expect(sessions.at(-1)).toMatchObject({ token: null, accountId: null });
  expect(readdirSync(dir)).toEqual(["desktop-config.json"]);
  expect(loadDesktopConfig(dir).account).toBeUndefined();
});

it("ignores a check that finishes after signing out", async () => {
  const { manager } = await signedIn();
  const release = cloud.hold();
  const check = manager.refresh();
  const signOut = manager.signOut();
  await vi.waitFor(() => expect(manager.getState().status).toBe("signed_out"));
  release();
  await Promise.all([check, signOut]);
  expect(manager.getState()).toMatchObject({ status: "signed_out", user: null });
  expect(loadDesktopConfig(dir).account).toBeUndefined();
});

it("limits focus checks but refreshes the balance after a top-up", async () => {
  const { manager, opened } = await signedIn();
  const checks = () => cloud.requests.filter(({ route }) => route === "/me").length;
  const before = checks();
  manager.onFocus();
  expect(checks()).toBe(before);
  await manager.openTopUp();
  await manager.openUsage();
  expect(opened.slice(-2)).toEqual([
    `${cloud.origin}/app?tab=billing`,
    `${cloud.origin}/app?tab=usage`,
  ]);
  cloud.balanceMicroUsd = 9_000_000;
  manager.onFocus();
  await manager.refresh();
  expect(manager.getState().balanceMicroUsd).toBe(9_000_000);
  const settled = checks();
  manager.onFocus();
  await manager.refresh();
  advance(60_000);
  manager.onFocus();
  await manager.refresh();
  expect(checks()).toBeGreaterThan(settled);
});

it("shows the new balance after spending, with one check for charges close together", async () => {
  const { manager } = await signedIn();
  const checks = () => cloud.requests.filter(({ route }) => route === "/me").length;
  await manager.openTopUp();
  const before = checks();
  cloud.balanceMicroUsd = 4_982_000;
  manager.onBalanceSpent();
  manager.onBalanceSpent();
  await vi.waitFor(() => expect(manager.getState().balanceMicroUsd).toBe(4_982_000), {
    timeout: 5000,
  });
  expect(checks()).toBe(before + 1);
  manager.onFocus();
  await manager.refresh();
  expect(checks()).toBe(before + 2);
});

it("remembers the AI source per installation and requires an account for Cloud", async () => {
  const signedOut = launch().manager;
  expect(() => signedOut.setAiSource("cloud")).toThrow(/Sign in/);
  signedOut.setAiSource(null);
  expect(launch().manager.getState()).toMatchObject({ aiSource: null, aiSourcePrompted: true });
  const { manager } = await signedIn();
  manager.setAiSource("cloud");
  expect(launch().manager.getState()).toMatchObject({ aiSource: "cloud", aiSourcePrompted: true });
});

it("defaults to personal keys only in builds that do not require an account", () => {
  expect(launch().sessions.at(-1)?.aiSource).toBeNull();
  expect(launch({ required: false }).sessions.at(-1)?.aiSource).toBe("byok");
});
