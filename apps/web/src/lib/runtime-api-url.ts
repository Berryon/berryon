import { getApiOrigin } from "@repo/shared";

export function resolveRuntimeApiUrl(
  production: boolean,
  browserOrigin: string | undefined,
  developmentUrl?: string,
  sameOrigin?: boolean,
): string {
  // SSR/prerender only renders UI; there is no visitor origin or browser API request yet.
  if (production) {
    if (sameOrigin) return developmentUrl || browserOrigin || "";
    return browserOrigin ? getApiOrigin(browserOrigin) : "";
  }
  return developmentUrl || "http://localhost:3060";
}
