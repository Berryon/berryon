import assert from "node:assert/strict";
import test from "node:test";
import type { ReleaseCampaign } from "./release-campaign";
import {
  getActiveCampaigns,
  getLaunchModelIds,
  isCampaignActive,
  MAX_ACTIVE_RELEASE_CAMPAIGNS,
  RELEASE_CAMPAIGNS,
} from "./release-campaign";

const day = 86_400_000;

function campaign(overrides: Partial<ReleaseCampaign> & { id: string }): ReleaseCampaign {
  return {
    modelId: "seedream-5.5",
    label: { en: "x", "zh-CN": "x", ja: "x", ko: "x" },
    href: "/x",
    startedAt: "2026-11-01T00:00:00.000Z",
    activeDays: 10,
    ...overrides,
  };
}

test("a campaign is active only inside its own window", () => {
  const start = Date.parse("2026-11-01T00:00:00.000Z");
  const c = campaign({ id: "a", activeDays: 10 });
  assert.equal(isCampaignActive(c, start - 1), false);
  assert.equal(isCampaignActive(c, start), true);
  assert.equal(isCampaignActive(c, start + 10 * day - 1), true);
  assert.equal(isCampaignActive(c, start + 10 * day), false);
});

test("active campaigns are sorted newest first and capped", () => {
  const now = Date.parse("2026-11-21T00:00:00.000Z");
  const list = getActiveCampaigns(now, 3);
  assert.ok(list.length <= MAX_ACTIVE_RELEASE_CAMPAIGNS);
  for (let i = 1; i < list.length; i += 1) {
    assert.ok(Date.parse(list[i - 1].startedAt) >= Date.parse(list[i].startedAt));
  }
});

test("an empty window yields no campaigns", () => {
  assert.deepEqual(getActiveCampaigns(Date.parse("2020-01-01T00:00:00.000Z")), []);
});

test("the limit caps a larger active set, newest first", () => {
  const now = Date.parse("2026-11-21T00:00:00.000Z");
  const pools = [1, 2, 3, 4].map((dayOffset) =>
    campaign({
      id: `c${dayOffset}`,
      startedAt: `2026-11-1${dayOffset}T00:00:00.000Z`,
      activeDays: 30,
    }),
  );
  const active = getActiveCampaigns(now, 3, pools);
  assert.deepEqual(
    active.map((c) => c.id),
    ["c4", "c3", "c2"],
  );
});

test("launch model ids come from the given campaigns", () => {
  const ids = getLaunchModelIds([campaign({ id: "a", modelId: "m-1" })]);
  assert.deepEqual([...ids], ["m-1"]);
});

test("the registry ships Seedream 5.5 with the dialog target and Kling Image 4.0 as a link", () => {
  const seedream = RELEASE_CAMPAIGNS.find((c) => c.id === "2026-11-seedream-5-5");
  const kling = RELEASE_CAMPAIGNS.find((c) => c.id === "2026-11-kling-image-4-0");
  assert.equal(seedream?.target, "dialog");
  assert.equal(seedream?.href, "/seedream-5-5");
  assert.equal(kling?.modelId, "kling-v4-long-image");
  assert.equal(kling?.href, "/kling-image-4-0-long-image");
  assert.equal(kling?.target, undefined);
});
