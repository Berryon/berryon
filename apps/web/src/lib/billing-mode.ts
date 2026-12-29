import { env } from "@/env";
import {
  isDesktopCloud,
  selectDesktopCloud,
  selectOwnKeys,
  useDesktopAccountStore,
} from "./desktop-account";

export function isBillingEnabled(): boolean {
  return !env.VITE_SELF_HOST_MODE || isDesktopCloud();
}

export function useBillingEnabled(): boolean {
  const cloud = useDesktopAccountStore(selectDesktopCloud);
  return !env.VITE_SELF_HOST_MODE || cloud;
}

export function useOwnKeys(): boolean {
  const own = useDesktopAccountStore(selectOwnKeys);
  return env.VITE_SELF_HOST_MODE && own;
}

export function isPaidFromBalance(task: { provider?: string }): boolean {
  return !env.VITE_SELF_HOST_MODE || task.provider === "desktop_cloud";
}
