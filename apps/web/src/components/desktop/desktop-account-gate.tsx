import { type ReactNode, useEffect, useState } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import {
  connectDesktopAccount,
  type DesktopAccountState,
  useDesktopAccountStore,
} from "@/lib/desktop-account";
import { AiSourceChoice } from "./ai-source-choice";
import { DesktopSignIn } from "./desktop-sign-in";

export type DesktopGateView = "app" | "loading" | "failed" | "sign-in" | "choose";

export function getDesktopGateView(
  phase: "absent" | "pending" | "failed" | "ready",
  account: DesktopAccountState | null,
): DesktopGateView {
  if (phase === "absent") return "app";
  if (phase === "failed") return "failed";
  if (!account) return "loading";
  if (!account.required) return "app";
  if (account.status === "loading") return "loading";
  if (account.status !== "signed_in") return "sign-in";
  return account.aiSourcePrompted ? "app" : "choose";
}

export function DesktopAccountGate({ children }: { children: ReactNode }) {
  const phase = useDesktopAccountStore((state) => state.phase);
  const account = useDesktopAccountStore((state) => state.account);
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt reads the account again.
  useEffect(() => connectDesktopAccount(), [attempt]);

  const view = getDesktopGateView(phase, account);
  if (view === "app" && !opened) setOpened(true);

  return (
    <>
      {opened ? children : null}
      {view === "loading" && !opened ? <LoadingScreen /> : null}
      {view === "failed" || view === "sign-in" ? (
        <DesktopSignIn account={account} onReload={() => setAttempt((value) => value + 1)} />
      ) : null}
      {view === "choose" && account ? <AiSourceChoice account={account} /> : null}
    </>
  );
}
