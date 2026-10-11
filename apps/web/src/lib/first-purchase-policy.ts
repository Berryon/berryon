const STORAGE_PREFIX = "berryon.firstCreation.acknowledged:";
const acknowledgedUsers = new Set<string>();

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

export function hasAcknowledgedFirstPurchase(userId: string): boolean {
  if (acknowledgedUsers.has(userId)) return true;
  try {
    return window.localStorage.getItem(storageKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function acknowledgeFirstPurchase(userId: string) {
  acknowledgedUsers.add(userId);
  try {
    window.localStorage.setItem(storageKey(userId), "1");
  } catch {
    // Keep the dismissal for this session when browser storage is unavailable.
  }
}

export function shouldPromptFirstPurchase(profile: {
  hasPurchasedCredits?: boolean;
  plan?: { effectiveTier?: string };
}): boolean {
  return profile.plan?.effectiveTier === "free" && profile.hasPurchasedCredits === false;
}
