import type { CloudSession } from "../shared/cloud-session";
import type {
  DesktopAccountError,
  DesktopAccountState,
  DesktopAccountUser,
  DesktopAiSource,
  DesktopConfig,
} from "../shared/types";
import type { AccountClient, AccountGrant, ExchangeResult } from "./account-client";
import type { AccountCredential } from "./secrets";

export const OFFLINE_LIMIT_MS = 30 * 24 * 60 * 60_000;

const FOCUS_CHECK_INTERVAL_MS = 60_000;
const TOP_UP_WINDOW_MS = 30 * 60_000;
const SPEND_SETTLE_MS = 1000;
const CLOCK_SAVE_INTERVAL_MS = 60 * 60_000;

type AccountSettings = Pick<DesktopConfig, "aiSource" | "aiSourcePrompted" | "account">;

export interface AccountManagerHost {
  required: boolean;
  webOrigin: string;
  apiOrigin: string;
  appVersion: string;
  client: Pick<AccountClient, "me" | "signOut">;
  connect(signal: AbortSignal, discard: (grant: AccountGrant) => void): Promise<ExchangeResult>;
  credentials: {
    load(): AccountCredential | null;
    save(credential: AccountCredential): void;
    clear(): void;
  };
  settings: { read(): AccountSettings; write(patch: AccountSettings): void };
  now(): number;
  monotonic(): number;
  openExternal(url: string): Promise<void>;
  activeGenerations(): Promise<number>;
  confirmSignOut(): Promise<boolean>;
  onState(state: DesktopAccountState): void;
  onSession(session: CloudSession | null): void;
}

export type AccountManager = ReturnType<typeof createAccountManager>;

export function createAccountManager(host: AccountManagerHost) {
  let credential: AccountCredential | null = null;
  let user: DesktopAccountUser | null = null;
  let lastCheckedAt: number | null = null;
  let balanceMicroUsd: number | null = null;
  let offline = false;
  let error: DesktopAccountError | null = null;
  let started = false;

  let attempt: { controller: AbortController; done: Promise<void> } | null = null;
  let check: { credential: AccountCredential; done: Promise<void> } | null = null;
  let firstCheck = false;
  let signingOut: Promise<void> | null = null;
  let lastCheckStartedAt = Number.NEGATIVE_INFINITY;
  let topUpOpenedAt: number | null = null;
  let spendTimer: ReturnType<typeof setTimeout> | undefined;

  let highestTimeSeen = 0;
  let savedTimeSeen = 0;
  let monotonicAt = host.monotonic();

  let session: CloudSession | null = null;
  let publishedState = "";
  let publishedSession = "null";

  function currentTime(): number {
    const monotonic = host.monotonic();
    const elapsed = Math.max(0, monotonic - monotonicAt);
    monotonicAt = monotonic;
    highestTimeSeen = Math.max(highestTimeSeen + elapsed, host.now());
    return highestTimeSeen;
  }

  function status(): DesktopAccountState["status"] {
    if (attempt) return "connecting";
    if (!started) return "loading";
    if (!credential) return "signed_out";
    if (user && lastCheckedAt !== null && currentTime() - lastCheckedAt < OFFLINE_LIMIT_MS)
      return "signed_in";
    return firstCheck ? "loading" : "verification_required";
  }

  function aiSource(): DesktopAiSource | null {
    const source = host.settings.read().aiSource ?? null;
    return source === "cloud" && !credential ? null : source;
  }

  function getState(): DesktopAccountState {
    return {
      required: host.required,
      status: status(),
      user,
      balanceMicroUsd,
      offline,
      aiSource: aiSource(),
      aiSourcePrompted: host.settings.read().aiSourcePrompted === true,
      error,
    };
  }

  function save(patch: AccountSettings): void {
    try {
      host.settings.write(patch);
    } catch {
      console.error("Berryon could not save the account settings.");
    }
  }

  function saveCheck(): void {
    if (!user || lastCheckedAt === null) return;
    savedTimeSeen = currentTime();
    save({ account: { user, lastCheckedAt, highestTimeSeen: savedTimeSeen } });
  }

  function publish(): void {
    session = {
      apiOrigin: host.apiOrigin,
      token: credential?.token ?? null,
      accountId: credential?.accountId ?? null,
      aiSource: aiSource() ?? (host.required ? null : "byok"),
      appVersion: host.appVersion,
    };
    const nextSession = JSON.stringify(session);
    if (nextSession !== publishedSession) {
      publishedSession = nextSession;
      host.onSession(session);
    }
    const state = getState();
    const nextState = JSON.stringify(state);
    if (nextState !== publishedState) {
      publishedState = nextState;
      host.onState(state);
    }
  }

  function markChecked(): void {
    highestTimeSeen = host.now();
    monotonicAt = host.monotonic();
    lastCheckedAt = highestTimeSeen;
    offline = false;
    saveCheck();
  }

  function forget(): void {
    credential = null;
    user = null;
    lastCheckedAt = null;
    balanceMicroUsd = null;
    offline = false;
    topUpOpenedAt = null;
    try {
      host.credentials.clear();
    } catch {
      console.error("Berryon could not remove the saved account.");
    }
    const source = host.settings.read().aiSource;
    save({ account: undefined, aiSource: source === "cloud" ? undefined : source });
  }

  async function runCheck(current: AccountCredential): Promise<void> {
    const result = await host.client.me(current.token);
    if (credential !== current) return;
    if (result.ok && result.user.id === current.accountId) {
      if (balanceMicroUsd !== null && (result.balanceMicroUsd ?? 0) > balanceMicroUsd)
        topUpOpenedAt = null;
      user = result.user;
      balanceMicroUsd = result.balanceMicroUsd;
      if (error === "client_outdated") error = null;
      markChecked();
    } else if (!result.ok && result.reason === "rejected") {
      forget();
    } else if (!result.ok && result.reason === "outdated") {
      offline = false;
      error = "client_outdated";
    } else {
      offline = true;
    }
  }

  function refresh(): Promise<void> {
    const current = credential;
    if (!current) return Promise.resolve();
    if (check?.credential === current) return check.done;
    lastCheckStartedAt = host.monotonic();
    const entry = {
      credential: current,
      done: runCheck(current).finally(() => {
        if (check === entry) check = null;
        firstCheck = false;
        publish();
      }),
    };
    check = entry;
    return entry.done;
  }

  function adopt(grant: AccountGrant): void {
    const previous = credential;
    const source = host.settings.read().aiSource;
    credential = { token: grant.token, accountId: grant.user.id };
    user = grant.user;
    balanceMicroUsd = null;
    try {
      host.credentials.save(credential);
    } catch {
      console.error("Berryon could not save the account. Sign in again after restarting.");
    }
    if (previous && previous.accountId !== credential.accountId && source === "cloud")
      save({ aiSource: undefined });
    markChecked();
    if (previous && previous.token !== credential.token) void host.client.signOut(previous.token);
  }

  function cancelAttempt(): void {
    const current = attempt;
    attempt = null;
    current?.controller.abort();
  }

  async function runSignIn(controller: AbortController): Promise<void> {
    const discard = (grant: AccountGrant) => void host.client.signOut(grant.token);
    const result = await host
      .connect(controller.signal, discard)
      .catch((): ExchangeResult => ({ ok: false, error: "network" }));
    if (attempt?.controller !== controller) {
      if (result.ok) discard(result.value);
      return;
    }
    attempt = null;
    if (result.ok) adopt(result.value);
    else error = result.error;
    publish();
    if (result.ok) void refresh();
  }

  async function runSignOut(): Promise<void> {
    const current = credential;
    if (current) {
      const active = await host.activeGenerations().catch(() => 0);
      if (active > 0 && !(await host.confirmSignOut())) return;
      if (credential !== current) return;
    }
    cancelAttempt();
    error = null;
    if (current) forget();
    publish();
    if (current) await host.client.signOut(current.token);
  }

  return {
    getState,
    getSession: () => session,
    refresh,

    start(): void {
      credential = host.credentials.load();
      const cached = host.settings.read().account;
      if (credential && cached?.user.id === credential.accountId) {
        user = cached.user;
        lastCheckedAt = cached.lastCheckedAt;
        highestTimeSeen = Math.max(cached.highestTimeSeen, cached.lastCheckedAt);
      }
      currentTime();
      saveCheck();
      firstCheck = credential !== null;
      started = true;
      publish();
      void refresh();
    },

    signIn(): Promise<void> {
      if (attempt) return attempt.done;
      if (["loading", "signed_in"].includes(status())) return Promise.resolve();
      const controller = new AbortController();
      error = null;
      attempt = { controller, done: Promise.resolve() };
      publish();
      const done = runSignIn(controller);
      if (attempt?.controller === controller) attempt.done = done;
      return done;
    },

    async cancelSignIn(): Promise<void> {
      if (!attempt) return;
      cancelAttempt();
      publish();
    },

    signOut(): Promise<void> {
      signingOut ??= runSignOut().finally(() => {
        signingOut = null;
      });
      return signingOut;
    },

    setAiSource(source: DesktopAiSource | null): void {
      if (source === "cloud" && !credential) throw new Error("Sign in to use Berryon Cloud");
      save({ aiSource: source ?? undefined, aiSourcePrompted: true });
      publish();
    },

    async openTopUp(): Promise<void> {
      topUpOpenedAt = host.monotonic();
      await host.openExternal(`${host.webOrigin}/app?tab=billing`);
    },

    async openUsage(): Promise<void> {
      await host.openExternal(`${host.webOrigin}/app?tab=usage`);
    },

    onFocus(): void {
      const now = host.monotonic();
      const toppingUp = topUpOpenedAt !== null && now - topUpOpenedAt < TOP_UP_WINDOW_MS;
      if (toppingUp || now - lastCheckStartedAt >= FOCUS_CHECK_INTERVAL_MS) void refresh();
    },

    onBalanceSpent(): void {
      clearTimeout(spendTimer);
      spendTimer = setTimeout(async () => {
        await check?.done;
        await refresh();
      }, SPEND_SETTLE_MS);
    },

    tick(): void {
      if (!credential) return;
      if (currentTime() - savedTimeSeen >= CLOCK_SAVE_INTERVAL_MS) saveCheck();
      publish();
      if (offline || status() === "verification_required") void refresh();
    },
  };
}
