import assert from "node:assert/strict";
import test from "node:test";
import {
  getNodeFlowMentionShortcutIndex,
  NODE_FLOW_MENTION_SHORTCUT_LIMIT,
} from "./node-flow-mention-shortcut";

test("maps the supported digits to zero-based row indices", () => {
  assert.equal(NODE_FLOW_MENTION_SHORTCUT_LIMIT, 9);
  assert.equal(getNodeFlowMentionShortcutIndex("1", 9), 0);
  assert.equal(getNodeFlowMentionShortcutIndex("5", 9), 4);
  assert.equal(getNodeFlowMentionShortcutIndex("9", 9), 8);
});

test("rejects zero, non-digits and multi-character keys", () => {
  assert.equal(getNodeFlowMentionShortcutIndex("0", 9), null);
  assert.equal(getNodeFlowMentionShortcutIndex("a", 9), null);
  assert.equal(getNodeFlowMentionShortcutIndex("#", 9), null);
  assert.equal(getNodeFlowMentionShortcutIndex("", 9), null);
  assert.equal(getNodeFlowMentionShortcutIndex("10", 9), null);
  assert.equal(getNodeFlowMentionShortcutIndex("12", 9), null);
  assert.equal(getNodeFlowMentionShortcutIndex("Enter", 9), null);
  assert.equal(getNodeFlowMentionShortcutIndex(" 1", 9), null);
});

test("respects the visible row count", () => {
  assert.equal(getNodeFlowMentionShortcutIndex("1", 1), 0);
  assert.equal(getNodeFlowMentionShortcutIndex("2", 1), null);
  assert.equal(getNodeFlowMentionShortcutIndex("5", 5), 4);
  assert.equal(getNodeFlowMentionShortcutIndex("6", 5), null);
  assert.equal(getNodeFlowMentionShortcutIndex("9", 8), null);
});

test("reports nothing when there are no rows", () => {
  assert.equal(getNodeFlowMentionShortcutIndex("1", 0), null);
  assert.equal(getNodeFlowMentionShortcutIndex("1", -3), null);
  assert.equal(getNodeFlowMentionShortcutIndex("1", Number.NaN), null);
  assert.equal(getNodeFlowMentionShortcutIndex("1", Number.POSITIVE_INFINITY), null);
});

test("keeps working when more rows than shortcut digits are visible", () => {
  assert.equal(getNodeFlowMentionShortcutIndex("1", 30), 0);
  assert.equal(getNodeFlowMentionShortcutIndex("9", 30), 8);
});

test("only the frozen limit is addressable", () => {
  assert.equal(getNodeFlowMentionShortcutIndex("9", 30), NODE_FLOW_MENTION_SHORTCUT_LIMIT - 1);
  assert.equal(getNodeFlowMentionShortcutIndex("0", 30), null);
});

test("is deterministic and does not read browser state", () => {
  const first = getNodeFlowMentionShortcutIndex("3", 4);
  const second = getNodeFlowMentionShortcutIndex("3", 4);
  assert.equal(first, second);
  assert.equal(first, 2);
});
