import assert from "node:assert/strict";
import test from "node:test";
import {
  ACTIVE_RELEASE_CAMPAIGN,
  getReleaseCampaignStorage,
  isReleaseCampaignContentReady,
  MAX_SEEN_RELEASE_CAMPAIGNS,
  markReleaseCampaignSeen,
  RELEASE_CAMPAIGN_STORAGE_KEY,
  readSeenReleaseCampaignIds,
  shouldDismissReleaseCampaignAfterStorageChange,
  shouldShowReleaseCampaign,
} from "./release-campaign";

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));

  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key) {
      return values.get(key) ?? null;
    },
    key(index) {
      return [...values.keys()][index] ?? null;
    },
    removeItem(key) {
      values.delete(key);
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

test("active release campaign announces the Seedream 5.5 launch", () => {
  assert.equal(ACTIVE_RELEASE_CAMPAIGN.id, "2026-11-seedream-5-5");
  assert.deepEqual([...ACTIVE_RELEASE_CAMPAIGN.features], ["seedream-55", "model-launch"]);
  assert.equal(ACTIVE_RELEASE_CAMPAIGN.href, "/seedream-5-5");
  assert.match(ACTIVE_RELEASE_CAMPAIGN.beforeSrc, /^\/seedream-5-5\/.+\.webp$/);
  assert.match(ACTIVE_RELEASE_CAMPAIGN.afterSrc, /^\/seedream-5-5\/.+\.webp$/);
  assert.match(ACTIVE_RELEASE_CAMPAIGN.modelSrc, /^\/seedream-5-5\/.+\.webp$/);
});

test("campaign presentation waits for real app content and the loading screen to clear", () => {
  const documentLike = (selectors: Set<string>) => ({
    querySelector(selector: string) {
      return selectors.has(selector) ? {} : null;
    },
  });

  assert.equal(isReleaseCampaignContentReady(documentLike(new Set())), false);
  assert.equal(
    isReleaseCampaignContentReady(
      documentLike(new Set(["[data-release-campaign-ready]", '[aria-label="Loading Berryon"]'])),
    ),
    false,
  );
  assert.equal(
    isReleaseCampaignContentReady(documentLike(new Set(["[data-release-campaign-ready]"]))),
    true,
  );
});

test("unseen campaign is visible and becomes hidden after marking it seen", () => {
  const storage = createMemoryStorage();

  assert.equal(shouldShowReleaseCampaign(storage, ACTIVE_RELEASE_CAMPAIGN.id), true);

  markReleaseCampaignSeen(storage, ACTIVE_RELEASE_CAMPAIGN.id);

  assert.equal(shouldShowReleaseCampaign(storage, ACTIVE_RELEASE_CAMPAIGN.id), false);
});

test("malformed JSON fails open", () => {
  const storage = createMemoryStorage({
    [RELEASE_CAMPAIGN_STORAGE_KEY]: "{not-json",
  });

  assert.deepEqual(readSeenReleaseCampaignIds(storage), []);
  assert.equal(shouldShowReleaseCampaign(storage, ACTIVE_RELEASE_CAMPAIGN.id), true);
});

test("campaign history deduplicates and keeps the newest 20 ids in insertion order", () => {
  const storage = createMemoryStorage();

  for (let index = 0; index <= MAX_SEEN_RELEASE_CAMPAIGNS; index += 1) {
    markReleaseCampaignSeen(storage, `id-${index}`);
  }

  assert.deepEqual(
    readSeenReleaseCampaignIds(storage),
    Array.from({ length: MAX_SEEN_RELEASE_CAMPAIGNS }, (_, index) => `id-${index + 1}`),
  );

  markReleaseCampaignSeen(storage, "id-5");

  assert.deepEqual(readSeenReleaseCampaignIds(storage), [
    "id-1",
    "id-2",
    "id-3",
    "id-4",
    ...Array.from({ length: 15 }, (_, index) => `id-${index + 6}`),
    "id-5",
  ]);
});

test("storage read and write failures do not block the campaign", () => {
  const readFailure = {
    getItem() {
      throw new Error("read unavailable");
    },
  };
  const writeFailure = {
    getItem() {
      return null;
    },
    setItem() {
      throw new Error("write unavailable");
    },
  };

  assert.deepEqual(readSeenReleaseCampaignIds(readFailure), []);
  assert.equal(shouldShowReleaseCampaign(readFailure, ACTIVE_RELEASE_CAMPAIGN.id), true);
  assert.doesNotThrow(() => markReleaseCampaignSeen(writeFailure, ACTIVE_RELEASE_CAMPAIGN.id));
});

test("storage accessor catches a throwing localStorage property getter", () => {
  const windowLike = {
    get localStorage(): Storage {
      throw new Error("storage property unavailable");
    },
  };

  assert.equal(getReleaseCampaignStorage(windowLike), null);
});

test("a matching cross-tab storage change dismisses a campaign that became seen", () => {
  const storage = createMemoryStorage();

  assert.equal(
    shouldDismissReleaseCampaignAfterStorageChange(
      RELEASE_CAMPAIGN_STORAGE_KEY,
      storage,
      ACTIVE_RELEASE_CAMPAIGN.id,
    ),
    false,
  );

  markReleaseCampaignSeen(storage, ACTIVE_RELEASE_CAMPAIGN.id);

  assert.equal(
    shouldDismissReleaseCampaignAfterStorageChange(
      RELEASE_CAMPAIGN_STORAGE_KEY,
      storage,
      ACTIVE_RELEASE_CAMPAIGN.id,
    ),
    true,
  );
  assert.equal(
    shouldDismissReleaseCampaignAfterStorageChange(
      "unrelated-key",
      storage,
      ACTIVE_RELEASE_CAMPAIGN.id,
    ),
    false,
  );
});
