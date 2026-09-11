import { getApiOrigin } from "@repo/shared";

export function resolveRuntimeApiUrl(
  production: boolean,
  browserOrigin: string | undefined,
  developmentUrl?: string,
): string {
  // SSR/prerender only renders UI; there is no visitor origin or browser API request yet.
  if (production) return browserOrigin ? getApiOrigin(browserOrigin) : "";
  return developmentUrl || "http://localhost:3060";
}
