import assert from "node:assert/strict";
import test from "node:test";
import type { BrandKitDetail } from "@repo/shared";
import {
  BRAND_KIT_EDITOR_PROJECT_ID,
  createBrandKitEditorBrief,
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
