import assert from "node:assert/strict";
import test from "node:test";
import { releaseCampaignLaunchCopy } from "../../marketing/data/locales/release-campaign";
import { ACTIVE_RELEASE_CAMPAIGN, isReleaseCampaignLaunchActive } from "./release-campaign";

test("launch window opens on the campaign start and closes after the window", () => {
  const start = Date.parse(ACTIVE_RELEASE_CAMPAIGN.startedAt);
  assert.equal(isReleaseCampaignLaunchActive(14, start - 1), false);
  assert.equal(isReleaseCampaignLaunchActive(14, start), true);
  assert.equal(isReleaseCampaignLaunchActive(14, start + 13 * 86_400_000), true);
  assert.equal(isReleaseCampaignLaunchActive(14, start + 14 * 86_400_000), false);
  assert.equal(isReleaseCampaignLaunchActive(30, start + 14 * 86_400_000), true);
});

test("launch copy names Seedream 5.5 in every marketing locale", () => {
  for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
    const copy = releaseCampaignLaunchCopy[locale];
    for (const key of ["newLabel", "announcement", "learn", "title", "description", "action"]) {
      assert.ok(copy[key as keyof typeof copy]?.length > 0, `${locale}.${key}`);
    }
    assert.match(copy.announcement, /Seedream 5\.5/);
  }
});
