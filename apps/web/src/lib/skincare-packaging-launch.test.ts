import assert from "node:assert/strict";
import test from "node:test";
import { publicMediaAssets } from "@repo/shared";
import { skincarePackagingCase } from "../../marketing/data/locales/skincare-packaging-design";
import { marketingAssetUrl } from "../../marketing/lib/marketing-assets";
import { getLoginRedirectTarget } from "../pages/login-redirect";
import { createDefaultGenerationParams } from "./generation-params";
import {
  readPendingGenerationDraft,
  savePendingGenerationDraft,
} from "./pending-generation-draft-storage";
import {
  createSkincarePackagingTrialDraft,
  SKINCARE_PACKAGING_TRIAL_URL,
} from "./skincare-packaging-launch";

test("the MELT starter prepares one editable Image direction without submitting, including after reload", () => {
  const url = new URL(SKINCARE_PACKAGING_TRIAL_URL, "https://berryon.art");
  assert.equal(url.pathname, "/canvas/new");
  assert.equal(url.searchParams.get("example"), "skincare-packaging-design");
  assert.equal(getLoginRedirectTarget(url), SKINCARE_PACKAGING_TRIAL_URL);

  const draft = createSkincarePackagingTrialDraft();
  assert.deepEqual(draft.params, createDefaultGenerationParams());
  assert.equal(draft.params.mediaMode, "image");
  assert.equal(draft.params.numberOfImages, 1);
  assert.equal(draft.mode, undefined);
  assert.equal(draft.autoSubmit, false);
  assert.deepEqual(draft.referenceImages, [marketingAssetUrl(skincarePackagingCase.source.src)]);
  assert.equal(draft.referenceImages?.[0], publicMediaAssets[skincarePackagingCase.source.src].url);
  assert.match(draft.referenceImages?.[0] ?? "", /^https:\/\/img\.berryon\.art\/marketing\//);
  assert.equal(draft.prompt, skincarePackagingCase.starterPrompt);
  assert.match(draft.prompt, /one Quiet Metal packaging concept/);
  assert.match(draft.prompt, /two low, wide tins, one closed and one open/);
  assert.match(draft.prompt, /brushed champagne metal with small black MELT typography/);

  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  assert.equal(savePendingGenerationDraft("melt-project", draft, storage), true);
  assert.deepEqual(readPendingGenerationDraft("melt-project", storage), draft);
  assert.deepEqual(readPendingGenerationDraft("melt-project", storage), draft);
});
