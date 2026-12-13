import assert from "node:assert/strict";
import test from "node:test";
import { fetchSkillCatalog } from "./use-skill-catalog";

test("the shared catalog retains samples for official skills and orders ties consistently", async (t) => {
  const samples = [{ kind: "output", assetKey: "/skill-samples/example.webp" }];
  const skills = [
    { id: "photo-to-crayon", order: 2 },
    { id: "unlisted-skill", order: 0 },
    { id: "product-listing-pack", order: 1 },
    { id: "launch-campaign-pack", order: 1, samples },
  ];
  const { signal } = new AbortController();
  t.mock.method(globalThis, "fetch", async (_input: unknown, init: RequestInit) => {
    assert.equal(init.signal, signal);
    return Response.json({ success: true, data: { skills } });
  });
  assert.deepEqual(await fetchSkillCatalog(signal), [skills[3], skills[2], skills[0]]);
});
