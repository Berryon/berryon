/**
 * Bug class: a launch announcement that outlives its window. The Seedream 5.5 dialog kept opening
 * for signed-in users weeks after its campaign ended because only the bar checked the dates.
 *
 * Properties: at any instant, the bar shows only campaigns inside their window, newest first and
 * capped; and the dialog auto-opens exactly when its own campaign is inside its window.
 */
import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
  ACTIVE_RELEASE_CAMPAIGN,
  getActiveCampaigns,
  isCampaignActive,
  isDialogCampaignActive,
  MAX_ACTIVE_RELEASE_CAMPAIGNS,
  type ReleaseCampaign,
} from "./release-campaign";

const DAY = 86_400_000;
const EPOCH = Date.parse("2026-01-01T00:00:00.000Z");

const campaignArb = (id: string, target?: "dialog") =>
  fc
    .record({
      startDay: fc.integer({ min: 0, max: 400 }),
      activeDays: fc.integer({ min: 1, max: 60 }),
    })
    .map(
      ({ startDay, activeDays }): ReleaseCampaign => ({
        id,
        modelId: id,
        label: { en: id, "zh-CN": id, ja: id, ko: id },
        href: `/${id}`,
        startedAt: new Date(EPOCH + startDay * DAY).toISOString(),
        activeDays,
        ...(target ? { target } : {}),
      }),
    );

const campaignsArb = fc
  .tuple(
    campaignArb(ACTIVE_RELEASE_CAMPAIGN.id, "dialog"),
    fc.array(fc.integer({ min: 0, max: 1_000 }), { maxLength: 6 }),
  )
  .chain(([dialog, ids]) =>
    fc
      .tuple(...[...new Set(ids)].map((id) => campaignArb(`launch-${id}`)))
      .map((others) => [dialog, ...others]),
  );

const nowArb = fc.integer({ min: -30, max: 500 }).map((day) => EPOCH + day * DAY);

test("the bar never shows a campaign outside its window", () => {
  fc.assert(
    fc.property(campaignsArb, nowArb, (campaigns, now) => {
      const active = getActiveCampaigns(now, MAX_ACTIVE_RELEASE_CAMPAIGNS, campaigns);
      assert.ok(active.length <= MAX_ACTIVE_RELEASE_CAMPAIGNS);
      for (const campaign of active) assert.ok(isCampaignActive(campaign, now));
      for (let index = 1; index < active.length; index++) {
        assert.ok(Date.parse(active[index - 1].startedAt) >= Date.parse(active[index].startedAt));
      }
    }),
  );
});

test("the dialog auto-opens exactly while its own campaign runs", () => {
  fc.assert(
    fc.property(campaignsArb, nowArb, (campaigns, now) => {
      const dialog = campaigns[0];
      const end = Date.parse(dialog.startedAt) + dialog.activeDays * DAY;
      assert.equal(
        isDialogCampaignActive(now, campaigns),
        now >= Date.parse(dialog.startedAt) && now < end,
      );
    }),
  );
});
