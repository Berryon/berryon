export interface AccountBuild {
  requireAccount: boolean;
  webOrigin: string;
  apiOrigin: string;
}

declare const __BERRYON_ACCOUNT_BUILD__: AccountBuild;

const DEFAULT_BUILD: AccountBuild = {
  requireAccount: false,
  webOrigin: "https://berryon.ai",
  apiOrigin: "https://api.berryon.ai",
};

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

function parseOrigin(name: string, value: string | undefined, fallback: string): string {
  const raw = value?.trim().replace(/\/$/, "");
  if (!raw) return fallback;
  const url = URL.canParse(raw) ? new URL(raw) : null;
  const allowed =
    url?.protocol === "https:" || (url?.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname));
  if (!url || !allowed || url.origin !== raw)
    throw new Error(`${name} must be an https origin or an http loopback origin`);
  return url.origin;
}

export function parseAccountBuild(
  env: Record<string, string | undefined>,
  fallback: AccountBuild = DEFAULT_BUILD,
): AccountBuild {
  const required = env.BERRYON_DESKTOP_REQUIRE_ACCOUNT?.trim();
  if (required && required !== "true" && required !== "false")
    throw new Error("BERRYON_DESKTOP_REQUIRE_ACCOUNT must be true or false");
  return {
    requireAccount: required ? required === "true" : fallback.requireAccount,
    webOrigin: parseOrigin(
      "BERRYON_DESKTOP_WEB_ORIGIN",
      env.BERRYON_DESKTOP_WEB_ORIGIN,
      fallback.webOrigin,
    ),
    apiOrigin: parseOrigin(
      "BERRYON_DESKTOP_API_ORIGIN",
      env.BERRYON_DESKTOP_API_ORIGIN,
      fallback.apiOrigin,
    ),
  };
}

export function resolveAccountBuild(
  isPackaged: boolean,
  env: Record<string, string | undefined>,
  build: AccountBuild = typeof __BERRYON_ACCOUNT_BUILD__ === "undefined"
    ? DEFAULT_BUILD
    : __BERRYON_ACCOUNT_BUILD__,
): AccountBuild {
  return isPackaged ? build : parseAccountBuild(env, build);
}
