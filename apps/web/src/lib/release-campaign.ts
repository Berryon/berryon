export const OPEN_RELEASE_CAMPAIGN_EVENT = "berryon:open-release-campaign";

export const RELEASE_CAMPAIGN_STORAGE_KEY = "berryon.releaseCampaign.seenIds";
export const MAX_SEEN_RELEASE_CAMPAIGNS = 20;
export const RELEASE_CAMPAIGN_PRESENT_DELAY_MS = 700;

export const ACTIVE_RELEASE_CAMPAIGN = {
  id: "2026-09-sketch-gpt25",
  features: ["sketch-to-image", "draw-on-photo", "gpt-image-25"],
  heroSrc: "/release-campaign/sketch-20260910/sketch-canvas.webp",
  entrySrc: "/release-campaign/sketch-20260910/draw-on-photo.webp",
} as const;

export function isReleaseCampaignContentReady(
  documentLike: Pick<Document, "querySelector">,
): boolean {
  const contentReady = documentLike.querySelector("[data-release-campaign-ready]");
  const loadingScreen = documentLike.querySelector('[aria-label="Loading Berryon"]');
  return Boolean(contentReady) && !loadingScreen;
}

export function getReleaseCampaignStorage(windowLike: {
  readonly localStorage: Storage;
}): Storage | null {
  try {
    return windowLike.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readSeenReleaseCampaignIds(storage: Pick<Storage, "getItem">): string[] {
  try {
    const raw = storage.getItem(RELEASE_CAMPAIGN_STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((value): value is string => typeof value === "string");
  } catch {
    return [];
  }
}

export function markReleaseCampaignSeen(
  storage: Pick<Storage, "getItem" | "setItem">,
  campaignId: string,
): void {
  try {
    const seenIds = readSeenReleaseCampaignIds(storage).filter((id) => id !== campaignId);
    seenIds.push(campaignId);
    storage.setItem(
      RELEASE_CAMPAIGN_STORAGE_KEY,
      JSON.stringify(seenIds.slice(-MAX_SEEN_RELEASE_CAMPAIGNS)),
    );
  } catch {
    // Storage can be unavailable in private browsing or restricted contexts.
  }
}

export function shouldShowReleaseCampaign(
  storage: Pick<Storage, "getItem">,
  campaignId: string,
): boolean {
  return !readSeenReleaseCampaignIds(storage).includes(campaignId);
}

export function shouldDismissReleaseCampaignAfterStorageChange(
  changedKey: string | null,
  storage: Pick<Storage, "getItem">,
  campaignId: string,
): boolean {
  return (
    changedKey === RELEASE_CAMPAIGN_STORAGE_KEY && !shouldShowReleaseCampaign(storage, campaignId)
  );
}
