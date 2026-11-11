export const OPEN_RELEASE_CAMPAIGN_EVENT = "berryon:open-release-campaign";

export const RELEASE_CAMPAIGN_STORAGE_KEY = "berryon.releaseCampaign.seenIds";
export const MAX_SEEN_RELEASE_CAMPAIGNS = 20;
export const RELEASE_CAMPAIGN_PRESENT_DELAY_MS = 700;

/**
 * One campaign at a time. `beforeSrc`/`afterSrc` carry the story the carousel tells; both are
 * real Berryon runs so the dialog never illustrates a capability the product cannot reproduce.
 */
export const ACTIVE_RELEASE_CAMPAIGN = {
  id: "2026-11-seedream-5-5",
  features: ["seedream-55", "model-launch"],
  href: "/seedream-5-5",
  startedAt: "2026-11-11T00:00:00.000Z",
  // One source image and the third successive edit, so the pair shows what survived.
  beforeSrc: "/seedream-5-5/edit-source.webp",
  afterSrc: "/seedream-5-5/edit-round-3.webp",
  // Dense small text is the model's strongest text case.
  modelSrc: "/seedream-5-5/text-poster.webp",
} as const;

export function isReleaseCampaignLaunchActive(days: number, now = Date.now()) {
  const startedAt = Date.parse(ACTIVE_RELEASE_CAMPAIGN.startedAt);
  return now >= startedAt && now < startedAt + days * 86_400_000;
}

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
