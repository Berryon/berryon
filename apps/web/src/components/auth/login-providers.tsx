import { DiscordLogo } from "@phosphor-icons/react";
import { hcWithType } from "@repo/api/client";
import { type ReactNode, useEffect, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { env } from "@/env";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";

type CachedProviderState = {
  apiUrl: string;
  discord: boolean | null;
  expiresAt: number;
  pending: Promise<boolean> | null;
};

const providerCache: CachedProviderState = {
  apiUrl: "",
  discord: null,
  expiresAt: 0,
  pending: null,
};

export function resetLoginProvidersCacheForTests() {
  providerCache.apiUrl = "";
  providerCache.discord = null;
  providerCache.pending = null;
}

function getCachedDiscordAvailability(apiUrl: string): boolean | null {
  if (providerCache.apiUrl !== apiUrl || Date.now() >= providerCache.expiresAt) return null;
  return providerCache.discord;
}

async function fetchDiscordAvailability(apiUrl: string): Promise<boolean> {
  if (providerCache.apiUrl !== apiUrl) {
    providerCache.apiUrl = apiUrl;
    providerCache.discord = null;
    providerCache.pending = null;
  }
  const cached = getCachedDiscordAvailability(apiUrl);
  if (cached !== null) return cached;
  if (providerCache.pending) return providerCache.pending;

  const client = hcWithType(apiUrl);
  let request: Promise<boolean> | null = null;
  request = (async () => {
    try {
      const response = await client.api["login-providers"].$get({});
      if (!response.ok) return false;
      const result = await response.json();
      const enabled = result.data.discord === true;
      if (providerCache.pending === request) {
        providerCache.discord = enabled;
        providerCache.expiresAt = Date.now() + 60_000;
      }
      return enabled;
    } catch {
      // Google and email stay available when the optional provider list is unavailable.
      return false;
    } finally {
      if (providerCache.pending === request) providerCache.pending = null;
    }
  })();

  providerCache.pending = request;
  return request;
}

type Props = {
  children: ReactNode;
  className?: string;
  discordButtonClassName?: string;
  discordLabel: string;
  discordBusy?: boolean;
  disabled: boolean;
  onDiscord: () => void;
};

export function LoginProviders({
  children,
  className,
  discordButtonClassName,
  discordLabel,
  discordBusy = false,
  disabled,
  onDiscord,
}: Props) {
  const [discordEnabled, setDiscordEnabled] = useState<boolean>(() => {
    if (!env.VITE_DISCORD_LOGIN_ENABLED) return false;
    return getCachedDiscordAvailability(env.VITE_API_URL) ?? false;
  });

  useEffect(() => {
    if (!env.VITE_DISCORD_LOGIN_ENABLED) {
      setDiscordEnabled(false);
      return;
    }
    const cached = getCachedDiscordAvailability(env.VITE_API_URL);
    if (cached !== null) {
      setDiscordEnabled(cached);
      return;
    }
    let active = true;
    void fetchDiscordAvailability(env.VITE_API_URL).then((enabled) => {
      if (active) setDiscordEnabled(enabled);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {children}
      {discordEnabled && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          aria-busy={discordBusy || undefined}
          className={cn("w-full gap-2", discordButtonClassName)}
          disabled={disabled}
          onClick={onDiscord}
        >
          {discordBusy ? (
            <BerryonLoader size="inline" />
          ) : (
            <DiscordLogo weight="fill" className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{discordLabel}</span>
        </Button>
      )}
    </div>
  );
}
