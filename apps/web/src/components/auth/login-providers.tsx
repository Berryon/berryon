import { DiscordLogo, SpinnerGap } from "@phosphor-icons/react";
import { hcWithType } from "@repo/api/client";
import { type ReactNode, useEffect, useState } from "react";
import { env } from "@/env";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";

type CachedProviderState = {
  apiUrl: string;
  discord: boolean | null;
  pending: Promise<boolean> | null;
};

const providerCache: CachedProviderState = {
  apiUrl: "",
  discord: null,
  pending: null,
};

export function resetLoginProvidersCacheForTests() {
  providerCache.apiUrl = "";
  providerCache.discord = null;
  providerCache.pending = null;
}

function getCachedDiscordAvailability(apiUrl: string): boolean | null {
  if (providerCache.apiUrl !== apiUrl) return null;
  return providerCache.discord;
}

async function fetchDiscordAvailability(apiUrl: string): Promise<boolean> {
  if (providerCache.apiUrl !== apiUrl) {
    providerCache.apiUrl = apiUrl;
    providerCache.discord = null;
    providerCache.pending = null;
  }
  if (providerCache.discord !== null) return providerCache.discord;
  if (providerCache.pending) return providerCache.pending;

  const client = hcWithType(apiUrl);
  let request: Promise<boolean> | null = null;
  request = (async () => {
    try {
      const response = await client.api["login-providers"].$get({});
      if (!response.ok) return false;
      const result = await response.json();
      const enabled = result.data.discord === true;
      if (providerCache.apiUrl === apiUrl) providerCache.discord = enabled;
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
            <SpinnerGap className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          ) : (
            <DiscordLogo weight="fill" className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{discordLabel}</span>
        </Button>
      )}
    </div>
  );
}
