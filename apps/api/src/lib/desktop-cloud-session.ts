import { AsyncLocalStorage } from "node:async_hooks";
import { setActivePricingTariffs } from "@repo/shared";
import { isDesktopMode } from "./desktop-security";

export type DesktopAiSource = "cloud" | "byok";
export interface DesktopCloudSession {
  apiOrigin: string;
  token: string | null;
  accountId: string | null;
  aiSource: DesktopAiSource | null;
  appVersion: string;
}
type Session = Readonly<DesktopCloudSession> | null;
type Route = Pick<DesktopCloudSession, "aiSource" | "accountId"> & {
  mediaProviders?: { fal: boolean; apimart: boolean };
};
const listeners = new Set<(session: Session) => void>();
const rejectionListeners = new Set<() => void>();
const spendListeners = new Set<() => void>();
const routes = new AsyncLocalStorage<Route>();
let current: Session = null;

export function setDesktopCloudSession(session: Session) {
  if (isDesktopMode() && current?.aiSource === "cloud" && session?.aiSource !== "cloud")
    setActivePricingTariffs(null);
  current = session && Object.freeze({ ...session });
  for (const listener of listeners) listener(current);
}
export function getDesktopCloudSession() {
  return isDesktopMode() ? current : null;
}
export function onDesktopCloudSessionChange(listener: (session: Session) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function onDesktopAccountRejected(listener: () => void) {
  rejectionListeners.add(listener);
  return () => {
    rejectionListeners.delete(listener);
  };
}
export function reportDesktopAccountRejected() {
  for (const listener of rejectionListeners) listener();
}
export function onDesktopBalanceSpent(listener: () => void) {
  spendListeners.add(listener);
  return () => {
    spendListeners.delete(listener);
  };
}
export function reportDesktopBalanceSpent() {
  for (const listener of spendListeners) listener();
}
export function desktopRoute(): Route {
  const session = getDesktopCloudSession();
  return (
    routes.getStore() ?? {
      aiSource: session?.aiSource ?? null,
      accountId: session?.accountId ?? null,
    }
  );
}
export function withDesktopRoute<T>(route: Route, fn: () => T): T {
  return isDesktopMode() ? routes.run(route, fn) : fn();
}
export function isDesktopCloud() {
  return isDesktopMode() && desktopRoute().aiSource === "cloud";
}
export function isAiSourceUnchosen() {
  return isDesktopMode() && getDesktopCloudSession() !== null && !desktopRoute().aiSource;
}
export function providerKeysBlocked() {
  return isDesktopCloud() || isAiSourceUnchosen();
}
export function keyRequiredCode(code: string) {
  return isDesktopMode() && !desktopRoute().aiSource ? "AI_SOURCE_REQUIRED" : code;
}
export function desktopAccountMissing() {
  return (
    isDesktopCloud() &&
    (!getDesktopCloudSession()?.token ||
      getDesktopCloudSession()?.accountId !== desktopRoute().accountId)
  );
}
export function desktopAiStatus() {
  const session = getDesktopCloudSession();
  return {
    aiSource: session?.aiSource ?? null,
    billingEnabled: session?.aiSource === "cloud",
    cloudReady: Boolean(session?.token && session.accountId),
  };
}
