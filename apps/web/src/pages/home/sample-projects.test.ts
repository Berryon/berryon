import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { SAMPLE_PROJECTS, sampleProjectHref } from "./sample-projects";

test("home samples match the bundled example catalog and media", async () => {
  const root = new URL("../../../../../", import.meta.url);
  const { samples } = await import(new URL("examples/catalog.js", root).href);
  assert.deepEqual(
    SAMPLE_PROJECTS.map(({ key, editor }) => [key, editor]).sort(),
    samples.map(({ key, kind }: { key: string; kind: string }) => [key, kind]).sort(),
  );
  for (const sample of SAMPLE_PROJECTS) {
    assert.ok(existsSync(new URL(`.${sample.cover}`, root)), sample.cover);
  }
  assert.equal(sampleProjectHref("orbit"), "/examples/?open=orbit");
});
