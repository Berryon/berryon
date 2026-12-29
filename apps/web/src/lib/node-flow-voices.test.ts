import assert from "node:assert/strict";
import test from "node:test";
import { voices as en } from "@/locales/en/node-flow-voices";
import { voices as zh } from "@/locales/zh-CN/node-flow-voices";
import { listCuratedVoices, nodeFlowVoiceGender, nodeFlowVoiceLabel } from "./node-flow-voices";

test("every curated voice has its own name in both languages", () => {
  const ids = listCuratedVoices().map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(Object.keys(en).sort(), [...ids].sort());
  assert.deepEqual(Object.keys(zh).sort(), [...ids].sort());
  for (const names of [en, zh])
    assert.equal(new Set(Object.values(names)).size, Object.keys(names).length);
  for (const name of Object.values(zh)) assert.match(name, /\p{Script=Han}/u);
  assert.equal(zh.Calm_Woman, "沉静女声");
});

test("the gender agrees with the name people read", () => {
  for (const { id } of listCuratedVoices()) {
    const gender = nodeFlowVoiceGender(id);
    const name = zh[id as keyof typeof zh];
    if (/[女男]声/.test(name)) assert.equal(gender, name.includes("女声") ? "female" : "male", id);
  }
});

test("an unknown voice keeps the name it came with", () => {
  const t = (_key: string, options?: Record<string, unknown>) => String(options?.defaultValue);
  assert.equal(nodeFlowVoiceLabel(t, "custom", "Custom voice"), "Custom voice");
});
