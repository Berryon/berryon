import assert from "node:assert/strict";
import test from "node:test";
import {
  ACTIVE_RELEASE_CAMPAIGN,
  getActiveCampaigns,
  getLaunchModelIds,
  isDialogCampaignActive,
  RELEASE_CAMPAIGNS,
} from "./release-campaign";

const at = (iso: string) => Date.parse(iso);

test("the launch bar rotates the newest launches and drops expired ones", () => {
  const active = getActiveCampaigns(at("2026-12-14T12:00:00.000Z"));
  assert.deepEqual(
    active.map((campaign) => campaign.modelId),
    ["nano-banana-3", "happywan", "kling-v4-long-image"],
  );
  assert.deepEqual(
    getLaunchModelIds(active),
    new Set(["nano-banana-3", "happywan", "happywan-prime", "kling-v4-long-image"]),
  );
});

test("a launch leaves the bar after its active window", () => {
  const active = getActiveCampaigns(at("2027-01-08T00:00:00.000Z"));
  assert.equal(
    active.some((campaign) => campaign.modelId === "nano-banana-3"),
    false,
  );
});

test("the release dialog only auto-opens while its own campaign runs", () => {
  assert.equal(isDialogCampaignActive(at("2026-11-20T00:00:00.000Z")), true);
  assert.equal(isDialogCampaignActive(at("2026-12-14T00:00:00.000Z")), false);
});

test("the dialog media belongs to the campaign marked as a dialog", () => {
  const dialog = RELEASE_CAMPAIGNS.find((campaign) => campaign.target === "dialog");
  assert.equal(dialog?.id, ACTIVE_RELEASE_CAMPAIGN.id);
  assert.equal(dialog?.href, ACTIVE_RELEASE_CAMPAIGN.href);
  assert.equal(dialog?.startedAt, ACTIVE_RELEASE_CAMPAIGN.startedAt);
});

test("Kling 4.5 leads the launch bar for its release", () => {
  const active = getActiveCampaigns(at("2026-12-16T12:00:00.000Z"));
  assert.equal(active[0].modelId, "kling-v4.5-preview");
  assert.equal(active[0].href, "/kling-4-5-preview");
});

test("Muse launches with a dedicated page and an expiring new badge", () => {
  const active = getActiveCampaigns(at("2026-12-18T12:00:00.000Z"));
  assert.equal(active[0].modelId, "muse-video-2");
  assert.equal(active[0].href, "/muse-video-2");
  assert.equal(getLaunchModelIds(active).has("muse-video-2"), true);
  assert.equal(
    getLaunchModelIds(getActiveCampaigns(at("2027-01-17T00:00:00.000Z"))).has("muse-video-2"),
    false,
  );
});

test("Seedance 2.6 launches with a dedicated page and an expiring new badge", () => {
  const active = getActiveCampaigns(at("2026-12-21T12:00:00.000Z"));
  assert.equal(active[0].modelId, "seedance-2.6");
  assert.equal(active[0].href, "/seedance-2-6");
  assert.equal(getLaunchModelIds(active).has("seedance-2.6"), true);
  assert.equal(
    getLaunchModelIds(getActiveCampaigns(at("2027-01-20T00:00:00.000Z"))).has("seedance-2.6"),
    false,
  );
});

test("PixVerse V7 launches with a dedicated page and an expiring new badge", () => {
  const start = at("2026-12-30T00:00:00.000Z");
  assert.equal(getLaunchModelIds(getActiveCampaigns(start - 1)).has("pixverse-v7"), false);
  const active = getActiveCampaigns(start);
  assert.equal(active[0].id, "2026-12-pixverse-v7");
  assert.deepEqual(active[0].label, {
    en: "PixVerse V7",
    "zh-CN": "PixVerse V7",
    ja: "PixVerse V7",
    ko: "PixVerse V7",
  });
  assert.equal(active[0].modelId, "pixverse-v7");
  assert.equal(active[0].href, "/pixverse-v7");
  assert.equal(getLaunchModelIds(active).has("pixverse-v7"), true);
  assert.equal(
    getLaunchModelIds(getActiveCampaigns(at("2027-01-29T00:00:00.000Z"))).has("pixverse-v7"),
    false,
  );
});
test("Seedance 2.6 Flash launches with a dedicated page and an expiring new badge", () => {
  const active = getActiveCampaigns(at("2026-12-29T12:00:00.000Z"));
  assert.equal(active[0].modelId, "seedance-2.6-flash");
  assert.equal(active[0].href, "/seedance-2-6-flash");
  assert.equal(getLaunchModelIds(active).has("seedance-2.6-flash"), true);
  assert.equal(
    getLaunchModelIds(getActiveCampaigns(at("2027-01-28T00:00:00.000Z"))).has("seedance-2.6-flash"),
    false,
  );
});

test("Meta Muse Image 2 launches for 30 days", () => {
  const start = at("2026-12-30T00:00:00.000Z");
  const campaign = getActiveCampaigns(start).find((c) => c.id === "2026-12-muse-image-2");
  assert.equal(campaign?.href, "/muse-image-2");
  assert.deepEqual(campaign.label, {
    en: "Meta Muse Image 2",
    "zh-CN": "Meta Muse Image 2",
    ja: "Meta Muse Image 2",
    ko: "Meta Muse Image 2",
  });
  for (const id of ["muse-image-2"]) {
    assert.ok(!getLaunchModelIds(getActiveCampaigns(start - 1)).has(id));
    assert.ok(getLaunchModelIds([campaign]).has(id));
    assert.ok(!getLaunchModelIds(getActiveCampaigns(start + 30 * 86400000)).has(id));
  }
});

test("FLUX 3.1 Image launches for 30 days", () => {
  const start = at("2026-12-30T00:00:00.000Z");
  const campaign = getActiveCampaigns(start).find((c) => c.id === "2026-12-flux-3-1-image");
  assert.equal(campaign?.href, "/flux-3-1-image");
  assert.deepEqual(campaign.label, {
    en: "FLUX 3.1 Image",
    "zh-CN": "FLUX 3.1 Image",
    ja: "FLUX 3.1 Image",
    ko: "FLUX 3.1 Image",
  });
  for (const id of ["flux-3.1-image", "flux-3.1-image-fast"]) {
    assert.ok(!getLaunchModelIds(getActiveCampaigns(start - 1)).has(id));
    assert.ok(getLaunchModelIds([campaign]).has(id));
    assert.ok(!getLaunchModelIds(getActiveCampaigns(start + 30 * 86400000)).has(id));
  }
});
