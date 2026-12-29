import { create } from "zustand";
import { env } from "@/env";

export type DesktopAiSource = "cloud" | "byok";

export interface DesktopAccountState {
  required: boolean;
  status: "loading" | "signed_out" | "connecting" | "signed_in" | "verification_required";
  user: { id: string; name: string | null; email: string; image: string | null } | null;
  balanceMicroUsd: number | null;
  offline: boolean;
  aiSource: DesktopAiSource | null;
  aiSourcePrompted: boolean;
  error: "timeout" | "denied" | "network" | "client_outdated" | null;
}

export interface DesktopAccountBridge {
  getState(): Promise<DesktopAccountState>;
  signIn(): Promise<void>;
  cancelSignIn(): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
  setAiSource(source: DesktopAiSource | null): Promise<void>;
  openTopUp(): Promise<void>;
  openUsage(): Promise<void>;
  onChange(listener: (state: DesktopAccountState) => void): () => void;
}

type DesktopAccountStore =
  | { phase: "absent" | "pending" | "failed"; account: null }
  | { phase: "ready"; account: DesktopAccountState };

export const useDesktopAccountStore = create<DesktopAccountStore>()(() => ({
  phase: env.VITE_DESKTOP_MODE ? "pending" : "absent",
  account: null,
}));

function getBridge(): DesktopAccountBridge | undefined {
  if (!env.VITE_DESKTOP_MODE || typeof window === "undefined") return undefined;
  return (window as Window & { berryonDesktop?: { account?: DesktopAccountBridge } }).berryonDesktop
    ?.account;
}

export function connectDesktopAccount(): () => void {
  const bridge = getBridge();
  if (!bridge) {
    useDesktopAccountStore.setState({ phase: "absent", account: null });
    return () => {};
  }
  let waiting = true;
  const accept = (account: DesktopAccountState) => {
    waiting = false;
    useDesktopAccountStore.setState({ phase: "ready", account });
  };
  const unsubscribe = bridge.onChange(accept);
  bridge.getState().then(
    (account) => {
      if (waiting) accept(account);
    },
    () => {
      if (waiting) useDesktopAccountStore.setState({ phase: "failed", account: null });
    },
  );
  return () => {
    waiting = false;
    unsubscribe();
  };
}

export function useDesktopAccount(): DesktopAccountState | null {
  return useDesktopAccountStore((state) => state.account);
}

export function selectDesktopCloud(state: DesktopAccountStore): boolean {
  return state.account?.aiSource === "cloud";
}

export function getAiSource(account: DesktopAccountState | null): DesktopAiSource | null {
  if (!account) return "byok";
  return account.aiSource ?? (account.required ? null : "byok");
}

export function selectOwnKeys(state: DesktopAccountStore): boolean {
  return getAiSource(state.account) === "byok";
}

export function isAiSourceUnchosen(): boolean {
  return getAiSource(useDesktopAccountStore.getState().account) === null;
}

export function isDesktopCloud(): boolean {
  return selectDesktopCloud(useDesktopAccountStore.getState());
}

export async function runDesktopAccount(
  action: (bridge: DesktopAccountBridge) => Promise<void>,
): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  try {
    await action(bridge);
    return true;
  } catch {
    return false;
  }
}

export async function reopenSignIn(bridge: DesktopAccountBridge) {
  await bridge.cancelSignIn();
  await bridge.signIn();
}

export function getAccountInitials({ name, email }: { name: string | null; email: string }) {
  const words = (name?.trim() || email).split(/\s+/);
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
}

export function refreshDesktopBalance() {
  if (isDesktopCloud()) void runDesktopAccount((bridge) => bridge.refresh());
}
