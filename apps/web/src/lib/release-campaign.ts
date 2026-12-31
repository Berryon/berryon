import type { MarketingLocale } from "@/site/lib/i18n";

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

/**
 * An announcement-bar entry. The bar only carries a name and a destination; `target: "dialog"`
 * marks the one campaign that still explains itself in-app instead of linking out.
 *
 * `scripts/check-repo-invariants.ts` reads this list as plain data: every launched model needs an
 * entry whose `href` is its landing page, so keep each field a string literal.
 */
export type ReleaseCampaign = {
  id: string;
  modelId: string;
  modelIds?: readonly string[];
  label: Record<MarketingLocale, string>;
  href: string;
  startedAt: string;
  activeDays: number;
  target?: "dialog";
};

export const MAX_ACTIVE_RELEASE_CAMPAIGNS = 3;

export const RELEASE_CAMPAIGNS: ReleaseCampaign[] = [
  {
    id: "2026-12-pixverse-v7",
    modelId: "pixverse-v7",
    label: {
      en: "PixVerse V7",
      "zh-CN": "PixVerse V7",
      ja: "PixVerse V7",
      ko: "PixVerse V7",
    },
    href: "/pixverse-v7",
    startedAt: "2026-12-30T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-12-flux-3-1-image",
    modelId: "flux-3.1-image",
    modelIds: ["flux-3.1-image", "flux-3.1-image-fast"],
    label: {
      en: "FLUX 3.1 Image",
      "zh-CN": "FLUX 3.1 Image",
      ja: "FLUX 3.1 Image",
      ko: "FLUX 3.1 Image",
    },
    href: "/flux-3-1-image",
    startedAt: "2026-12-30T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-12-muse-image-2",
    modelId: "muse-image-2",
    label: {
      en: "Meta Muse Image 2",
      "zh-CN": "Meta Muse Image 2",
      ja: "Meta Muse Image 2",
      ko: "Meta Muse Image 2",
    },
    href: "/muse-image-2",
    startedAt: "2026-12-30T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-12-seedance-2-6-flash",
    modelId: "seedance-2.6-flash",
    label: {
      en: "Seedance 2.6 Flash",
      "zh-CN": "Seedance 2.6 Flash",
      ja: "Seedance 2.6 Flash",
      ko: "Seedance 2.6 Flash",
    },
    href: "/seedance-2-6-flash",
    startedAt: "2026-12-29T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-12-seedance-2-6",
    modelId: "seedance-2.6",
    label: {
      en: "Seedance 2.6",
      "zh-CN": "Seedance 2.6",
      ja: "Seedance 2.6",
      ko: "Seedance 2.6",
    },
    href: "/seedance-2-6",
    startedAt: "2026-12-21T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-12-muse-video-2",
    modelId: "muse-video-2",
    modelIds: ["muse-video-2", "muse-video-2-fast"],
    label: {
      en: "Meta Muse Video 2",
      "zh-CN": "Meta Muse Video 2",
      ja: "Meta Muse Video 2",
      ko: "Meta Muse Video 2",
    },
    href: "/muse-video-2",
    startedAt: "2026-12-18T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-12-kling-4-5-preview",
    modelId: "kling-v4.5-preview",
    label: {
      en: "Kling 4.5 Preview",
      "zh-CN": "Kling 4.5 Preview",
      ja: "Kling 4.5 Preview",
      ko: "Kling 4.5 Preview",
    },
    href: "/kling-4-5-preview",
    startedAt: "2026-12-16T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-12-nano-banana-3",
    modelId: "nano-banana-3",
    label: {
      en: "Nano Banana 3",
      "zh-CN": "Nano Banana 3",
      ja: "Nano Banana 3",
      ko: "Nano Banana 3",
    },
    href: "/nano-banana-3",
    startedAt: "2026-12-09T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-12-happywan",
    modelId: "happywan",
    modelIds: ["happywan", "happywan-prime"],
    label: {
      en: "HappyWan",
      "zh-CN": "HappyWan",
      ja: "HappyWan",
      ko: "HappyWan",
    },
    href: "/happywan",
    startedAt: "2026-12-09T00:00:00.000Z",
    activeDays: 30,
  },
  {
    id: "2026-11-seedream-5-5",
    modelId: "seedream-5.5",
    label: {
      en: "Seedream 5.5",
      "zh-CN": "Seedream 5.5",
      ja: "Seedream 5.5",
      ko: "Seedream 5.5",
    },
    href: "/seedream-5-5",
    startedAt: "2026-11-11T00:00:00.000Z",
    activeDays: 30,
    target: "dialog",
  },
  {
    id: "2026-11-kling-image-4-0",
    modelId: "kling-v4-long-image",
    label: {
      en: "Kling Image 4.0",
      "zh-CN": "Kling Image 4.0",
      ja: "Kling Image 4.0",
      ko: "Kling Image 4.0",
    },
    href: "/kling-image-4-0-long-image",
    startedAt: "2026-11-20T00:00:00.000Z",
    activeDays: 30,
  },
];

export function isCampaignActive(campaign: ReleaseCampaign, now: number = Date.now()): boolean {
  const startedAt = Date.parse(campaign.startedAt);
  return now >= startedAt && now < startedAt + campaign.activeDays * 86_400_000;
}

/** Newest first, capped so the bar never turns into a queue of stale announcements. */
export function getActiveCampaigns(
  now: number = Date.now(),
  limit: number = MAX_ACTIVE_RELEASE_CAMPAIGNS,
  campaigns: ReleaseCampaign[] = RELEASE_CAMPAIGNS,
): ReleaseCampaign[] {
  return campaigns
    .filter((campaign) => isCampaignActive(campaign, now))
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .slice(0, limit);
}

/** The in-app dialog belongs to its campaign: once that campaign expires, the dialog stops too. */
export function isDialogCampaignActive(
  now: number = Date.now(),
  campaigns: ReleaseCampaign[] = RELEASE_CAMPAIGNS,
): boolean {
  const campaign = campaigns.find((entry) => entry.id === ACTIVE_RELEASE_CAMPAIGN.id);
  return campaign !== undefined && isCampaignActive(campaign, now);
}

export function getLaunchModelIds(campaigns: ReleaseCampaign[]): Set<string> {
  return new Set(campaigns.flatMap((campaign) => campaign.modelIds ?? [campaign.modelId]));
}
