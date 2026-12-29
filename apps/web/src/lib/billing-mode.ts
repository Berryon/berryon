import { env } from "@/env";
import { isDesktopCloud, selectDesktopCloud, useDesktopAccountStore } from "./desktop-account";

export function isBillingEnabled(): boolean {
  return !env.VITE_SELF_HOST_MODE || isDesktopCloud();
}

export function useBillingEnabled(): boolean {
  const cloud = useDesktopAccountStore(selectDesktopCloud);
  return !env.VITE_SELF_HOST_MODE || cloud;
}
