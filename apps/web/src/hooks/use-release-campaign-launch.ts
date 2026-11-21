import { useEffect, useState } from "react";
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

/** Announcements the bar should rotate right now. Empty until the effect runs, so SSR is stable. */
export function useActiveReleaseCampaigns(
  limit: number = MAX_ACTIVE_RELEASE_CAMPAIGNS,
): ReleaseCampaign[] {
  const [campaigns, setCampaigns] = useState<ReleaseCampaign[]>([]);
  useEffect(() => {
    setCampaigns(getActiveCampaigns(Date.now(), limit));
  }, [limit]);
  return campaigns;
}
