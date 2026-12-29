import assert from "node:assert/strict";
import test from "node:test";
import type { ByokProviderId } from "@repo/shared";
import { resolveStudioKeyAccess, resolveStudioKeyNotice } from "./studio-key-access";

const mediaModelProviders = {
  both: ["apimart" as const, "fal" as const],
  "fal-only": ["fal" as const],
};

function access(...configured: ByokProviderId[]) {
  return resolveStudioKeyAccess({
    mediaModelProviders,
    providers: (["apimart", "fal", "openai"] as const).map((provider) => ({
      provider,
      configuredByUser: configured.includes(provider),
      configuredByServer: false,
      keyPreview: null,
      baseUrl: null,
      model: null,
    })),
  });
}

test("a media key locks only the models that need the other provider", () => {
  const apimart = access("apimart");
  assert.deepEqual([...apimart.lockedModels], [["fal-only", "fal"]]);
  assert.equal(resolveStudioKeyNotice(apimart, "both", "en"), null);
  assert.match(resolveStudioKeyNotice(apimart, "fal-only", "en") ?? "", /fal/);
  assert.equal(access("fal").lockedModels.size, 0);
});

test("without any media key the picker stays unlocked and the notice names only capable providers", () => {
  const none = access("openai");
  assert.equal(none.chat, true);
  assert.equal(none.media, false);
  assert.equal(none.lockedModels.size, 0);
  assert.match(resolveStudioKeyNotice(none, "both", "en") ?? "", /APIMart \/ fal/);
  assert.doesNotMatch(resolveStudioKeyNotice(none, "fal-only", "en") ?? "", /APIMart/);
});

test("an installation without key status shows no notice", () => {
  assert.equal(resolveStudioKeyNotice(null, "fal-only", "zh-CN"), null);
});
