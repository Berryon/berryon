import { useEffect, useState } from "react";
import { isReleaseCampaignLaunchActive } from "@/lib/release-campaign";

/** Launch-bar window for the active release campaign; the config owns the start date. */
export function useReleaseCampaignLaunch(days: number) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    setActive(isReleaseCampaignLaunchActive(days));
  }, [days]);
  return active;
}
