import { env } from "@/env";
import {
  type DesktopAccountBridge,
  type DesktopAccountState,
  useDesktopAccountStore,
} from "./desktop-account";

export const signedInAccount: DesktopAccountState = {
  required: true,
  status: "signed_in",
  user: { id: "u1", name: "Mina Park", email: "mina@example.test", image: null },
  balanceMicroUsd: 12_400_000,
  offline: false,
  aiSource: "cloud",
  aiSourcePrompted: true,
  error: null,
};

export const signedOutAccount: DesktopAccountState = {
  ...signedInAccount,
  status: "signed_out",
  user: null,
  balanceMicroUsd: null,
  aiSource: null,
  aiSourcePrompted: false,
};

type Action = Exclude<keyof DesktopAccountBridge, "getState" | "onChange">;
type BridgeWindow = Window & {
  berryonDesktop?: {
    account: DesktopAccountBridge;
    getInfo: () => Promise<{ allowLocalByokUrls: boolean }>;
  };
};

export function installDesktopAccount(
  initial: DesktopAccountState,
  read: () => Promise<DesktopAccountState> = async () => initial,
) {
  const calls: string[] = [];
  const failing = new Set<Action>();
  const effects: Partial<Record<Action, () => void | Promise<void>>> = {};
  const listeners = new Set<(state: DesktopAccountState) => void>();
  let state = initial;
  const push = (patch: Partial<DesktopAccountState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener(state);
  };
  const action =
    (name: Action) =>
    async (...args: unknown[]) => {
      calls.push([name, ...args].join(":"));
      if (failing.has(name)) throw new Error("ipc");
      await effects[name]?.();
    };
  const bridge: DesktopAccountBridge = {
    getState: read,
    signIn: action("signIn"),
    cancelSignIn: action("cancelSignIn"),
    signOut: action("signOut"),
    refresh: action("refresh"),
    setAiSource: async (source) => {
      await action("setAiSource")(source);
      push({ aiSource: source, aiSourcePrompted: true });
    },
    openTopUp: action("openTopUp"),
    openUsage: action("openUsage"),
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  const target = window as BridgeWindow;
  env.VITE_DESKTOP_MODE = true;
  target.berryonDesktop = {
    account: bridge,
    getInfo: async () => ({ allowLocalByokUrls: false }),
  };
  return {
    calls,
    failing,
    effects,
    push,
    listeners,
    publish(next: DesktopAccountState) {
      state = next;
      useDesktopAccountStore.setState({ phase: "ready", account: next }, true);
    },
    remove() {
      env.VITE_DESKTOP_MODE = false;
      delete target.berryonDesktop;
      useDesktopAccountStore.setState({ phase: "absent", account: null }, true);
    },
  };
}
