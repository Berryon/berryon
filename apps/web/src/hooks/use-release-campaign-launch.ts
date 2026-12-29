import { useEffect, useMemo, useState } from "react";
import { APP_VERSION } from "@/lib/app-version";
import {
  getActiveCampaigns,
  isReleaseCampaignLaunchActive,
  MAX_ACTIVE_RELEASE_CAMPAIGNS,
  type ReleaseCampaign,
} from "@/lib/release-campaign";

/** Launch-bar window for the active release campaign; the config owns the start date. */
export function useReleaseCampaignLaunch(days: number) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    setActive(isReleaseCampaignLaunchActive(days));
  }, [days]);
  return active;
}

const builtAt = Date.parse(APP_VERSION);
const FIRST_RENDER_AT = Number.isNaN(builtAt) ? Date.now() : builtAt;

/** Starts from the build time, so prerendered pages already reserve the bar, then uses the clock. */
export function useActiveReleaseCampaigns(
  limit: number = MAX_ACTIVE_RELEASE_CAMPAIGNS,
): ReleaseCampaign[] {
  const [now, setNow] = useState(FIRST_RENDER_AT);
  useEffect(() => {
    setNow(Date.now());
  }, []);
  return useMemo(() => getActiveCampaigns(now, limit), [now, limit]);
}
