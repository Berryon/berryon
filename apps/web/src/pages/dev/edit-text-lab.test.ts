import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const page = () => readFileSync(resolve(import.meta.dirname, "edit-text-lab.tsx"), "utf8");

test("Edit Text Lab is a dev-only lazy route", () => {
  const source = readFileSync(resolve(import.meta.dirname, "../../App.tsx"), "utf8");

  assert.match(source, /EditTextLabPage/);
  assert.match(source, /\.\/pages\/dev\/edit-text-lab/);
  assert.match(source, /\/dev\/edit-text-lab/);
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
  assert.match(regions, /useManualRegion/);
  assert.match(regions, /onRemoveRegion/);
  assert.match(report, /serializeEditTextLabJson/);
  assert.match(report, /serializeEditTextLabMarkdown/);
  assert.match(report, /replacementCorrect/);
});
