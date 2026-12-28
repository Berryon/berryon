import assert from "node:assert/strict";
import test from "node:test";
import type { BrandKitDetail } from "@repo/shared";
import {
  BRAND_KIT_EDITOR_PROJECT_ID,
  brandKitExampleAsset,
  createBrandKitEditorBrief,
  createBrandKitExampleBrief,
  prepareBrandKitContent,
} from "./model";

test("brand kit editor converts between global content and the shared form shape", () => {
  const draft = createBrandKitEditorBrief();
  assert.equal(draft.projectId, BRAND_KIT_EDITOR_PROJECT_ID);
  assert.equal(draft.status, "draft");
  assert.equal(draft.brandKitId, undefined);

  const detail: BrandKitDetail = {
    id: "11e24a55-3b2f-4ddd-a201-bd6bf33f9c72",
    name: "馒奇",
    content: {
      ...draft,
      status: "ready",
      identity: { ...draft.identity, name: "stale name" },
    },
    projectCount: 2,
    updatedAt: "2026-07-29T00:00:00.000Z",
  };

  const editable = createBrandKitEditorBrief(detail);
  assert.equal(editable.identity.name, "馒奇");
  assert.equal(editable.brandKitId, detail.id);

  const content = prepareBrandKitContent({
    ...editable,
    identity: { ...editable.identity, name: "  馒奇  " },
  });
  assert.equal(content?.identity.name, "馒奇");
  assert.equal(content?.status, "ready");
  assert.equal("projectId" in (content ?? {}), false);
  assert.equal("brandKitId" in (content ?? {}), false);
});

test("brand kit editor rejects an empty brand name", () => {
  const draft = createBrandKitEditorBrief();
  assert.equal(prepareBrandKitContent(draft), null);
});

test("brand kit example is a complete editable draft without creating stored data", () => {
  const draft = createBrandKitExampleBrief(
    {
      positioning: "Positioning",
      audience: "Audience",
      styleSummary: "Visual guidance",
      logoNote: "Logo",
      referenceNote: "Brand world",
      tone: ["Precise", "Quiet", "Confident"],
    },
    "https://app.berryon.example",
  );

  assert.equal(draft.status, "draft");
  assert.equal(draft.identity.name, "ORBITA BOOKS");
  assert.equal(draft.references.length, 2);
  assert.equal(draft.references[0]?.url.startsWith("https://app.berryon.example/"), true);
  assert.equal(prepareBrandKitContent(draft)?.status, "ready");
});

test("self-host loads the example artwork from the published copy", () => {
  assert.equal(
    brandKitExampleAsset("brand-world-hero.webp", false),
    "/release-campaign/2026-08-brand-kits-agent-chat/brand-world-hero.webp",
  );
  assert.match(
    brandKitExampleAsset("brand-world-hero.webp", true),
    /^https:\/\/img\.berryon\.ai\/.+\/brand-world-hero\.webp$/,
  );
});
