import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { matchRoutes } from "react-router";
import { appRoutes } from "../../lib/app-route-config";
import { createRunAttempt } from "./edit-text-lab-state";
import { region, run } from "./edit-text-lab-test-utils";
import {
  canHumanPassEditTextAttempt,
  claimAutomaticRecognition,
  isEditTextLabRunReady,
  runEditTextLabBatch,
} from "./edit-text-lab-ui";

const page = () => readFileSync(resolve(import.meta.dirname, "edit-text-lab.tsx"), "utf8");

test("Edit Text Lab is a dev-only lazy route", () => {
  const source = readFileSync(resolve(import.meta.dirname, "../../App.tsx"), "utf8");

  assert.match(source, /EditTextLabPage/);
  assert.match(source, /\.\/pages\/dev\/edit-text-lab/);
  assert.equal(matchRoutes(appRoutes(true), "/dev/edit-text-lab")?.at(-1)?.route.id, "editTextLab");
  assert.equal(matchRoutes(appRoutes(), "/dev/edit-text-lab")?.at(-1)?.route.id, "notFound");
  assert.match(source, /const routes = appRoutes\(areDevLabsEnabled\)/);
  assert.match(source, /areDevLabsEnabled/);
});

test("Edit Text Lab workbench uses the shared API, state, and storage boundaries", () => {
  const source = page();

  assert.match(source, /prepareEditTextLab/);
  assert.match(source, /recognizeEditTextLab/);
  assert.match(source, /runEditTextLab/);
  assert.match(source, /loadEditTextLabState/);
  assert.match(source, /saveEditTextLabState/);
  assert.match(source, /appendAttempt/);
  assert.match(source, /findGroundTruthMatch/);
  assert.match(source, /runAllDefaults/);
  assert.match(source, /isEditTextLabRunReady/);
  assert.match(source, /CdnImage/);
  assert.match(source, /<section className="min-w-0/);
  assert.match(source, /<aside className="min-w-0/);
  assert.doesNotMatch(source, /components\/canvas|from "tldraw"/);
});

test("Edit Text Lab exposes inspection, manual-region, and report surfaces", () => {
  const inspector = readFileSync(
    resolve(import.meta.dirname, "edit-text-lab-inspector.tsx"),
    "utf8",
  );
  const regions = readFileSync(resolve(import.meta.dirname, "edit-text-lab-regions.tsx"), "utf8");
  const report = readFileSync(
    resolve(import.meta.dirname, "edit-text-lab-report-panel.tsx"),
    "utf8",
  );

  assert.match(inspector, /CdnImage/);
  assert.match(inspector, /"blink"/);
  assert.match(inspector, /"difference"/);
  assert.match(inspector, /"mask"/);
  assert.match(inspector, /"raw"/);
  assert.match(inspector, /onPointerDown/);
  assert.match(inspector, /Escape/);
  assert.match(inspector, /mix-blend-screen/);
  assert.match(inspector, /isModeAvailable/);
  assert.match(inspector, /mode === "source"/);
  assert.match(inspector, /if \(drawing\) setMode\("source"\)/);
  assert.match(inspector, /aria-label=\{t\("accessibility\.zoomIn"\)\}/);
  assert.match(inspector, /aria-label=\{t\("accessibility\.drawRegion"\)\}/);
  assert.match(regions, /useManualRegion/);
  assert.match(regions, /onRemoveRegion/);
  assert.match(report, /serializeEditTextLabJson/);
  assert.match(report, /serializeEditTextLabMarkdown/);
  assert.match(report, /replacementCorrect/);
  assert.match(report, /EditTextLabSummary/);
  assert.match(report, /canHumanPassEditTextAttempt/);
  assert.match(report, /SelectTrigger/);
  assert.match(report, /Switch/);
});

test("run readiness requires a recognition, region, and two distinct non-empty texts", () => {
  const ready = {
    recognitionId: "recognition-1",
    region: region(),
    sourceText: " CALM  SERUM ",
    replacementText: "GLOW SERUM",
  };
  assert.equal(isEditTextLabRunReady(ready), true);
  assert.equal(isEditTextLabRunReady({ ...ready, sourceText: " " }), false);
  assert.equal(isEditTextLabRunReady({ ...ready, replacementText: "CALM SERUM" }), false);
  assert.equal(isEditTextLabRunReady({ ...ready, recognitionId: null }), false);
  assert.equal(isEditTextLabRunReady({ ...ready, region: null }), false);
});

test("human pass remains available only for protected successful attempts", () => {
  assert.equal(canHumanPassEditTextAttempt(createRunAttempt(run())), true);
  assert.equal(canHumanPassEditTextAttempt(createRunAttempt(run("failed"))), false);

  const changedRun = run();
  changedRun.pixelMetrics = {
    outsideMaskChangedPixelCount: 1,
    outsideMaskChangedPercentage: 0.001,
  };
  if (changedRun.verification) changedRun.verification.automaticPass = false;
  assert.equal(canHumanPassEditTextAttempt(createRunAttempt(changedRun)), false);
});

test("automatic recognition is claimed once per sample until prepare resets it", () => {
  const attempts = new Set<"wellness-packaging">();

  assert.equal(claimAutomaticRecognition(attempts, "wellness-packaging"), true);
  assert.equal(claimAutomaticRecognition(attempts, "wellness-packaging"), false);
  attempts.clear();
  assert.equal(claimAutomaticRecognition(attempts, "wellness-packaging"), true);
});

test("batch execution keeps running after one sample throws", async () => {
  const visited: string[] = [];
  const failure = new Error("first sample failed");

  const failures = await runEditTextLabBatch(["first", "second", "third"], async (sample) => {
    visited.push(sample);
    if (sample === "first") throw failure;
  });

  assert.deepEqual(visited, ["first", "second", "third"]);
  assert.deepEqual(failures, [failure]);
});
