import assert from "node:assert/strict";
import test from "node:test";
import { clearNodeFlowDraft, reportNodeFlowDraft } from "./uncommitted-drafts";

test("a title becoming clean or unmounting cannot clear another editor's dirty report", () => {
  const changes: boolean[] = [];
  const report = (dirty: boolean) => changes.push(dirty);
  const title = Symbol("title");
  const body = Symbol("body");
  const prompt = Symbol("prompt");
  reportNodeFlowDraft(report, body, true);
  reportNodeFlowDraft(report, title, false);
  assert.equal(changes.at(-1), true);
  reportNodeFlowDraft(report, title, true);
  reportNodeFlowDraft(report, prompt, true);
  clearNodeFlowDraft(report, title);
  assert.equal(changes.at(-1), true);
  clearNodeFlowDraft(report, body);
  assert.equal(changes.at(-1), true);
  reportNodeFlowDraft(report, prompt, false);
  assert.equal(changes.at(-1), false);
  clearNodeFlowDraft(report, prompt);
  assert.equal(changes.at(-1), false);
});

test("separate page callbacks have isolated dirty registries", () => {
  const a: boolean[] = [];
  const b: boolean[] = [];
  const reportA = (dirty: boolean) => a.push(dirty);
  const reportB = (dirty: boolean) => b.push(dirty);
  const editor = Symbol("same owner");
  reportNodeFlowDraft(reportA, editor, true);
  reportNodeFlowDraft(reportB, editor, false);
  clearNodeFlowDraft(reportB, editor);
  assert.equal(a.at(-1), true);
  assert.equal(b.at(-1), false);
  clearNodeFlowDraft(reportA, editor);
  assert.equal(a.at(-1), false);
});
