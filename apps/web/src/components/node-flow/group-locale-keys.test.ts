import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { nodeFlow as en } from "../../locales/en/node-flow.ts";
import { nodeFlow as zh } from "../../locales/zh-CN/node-flow.ts";

const FILES = ["group-frames.tsx", "group-execution-dialog.tsx", "batch-queue.tsx"];

function lookup(tree: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined,
      tree,
    );
}

/** Every literal `t("a.b")` key these components use must exist in both locales. */
test("group, group-execution and batch components only use keys that exist in both locales", () => {
  for (const file of FILES) {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
    // Direct `t("key")` calls plus key tables such as REASON_KEYS/STATUS_KEYS in the dialog.
    const keys = [
      ...source.matchAll(/\bt\(\s*"([A-Za-z0-9_.]+)"/g),
      ...source.matchAll(/"((?:groupExecution|selection|batch)\.[A-Za-z0-9_.]+)"/g),
    ].map((match) => match[1]);
    assert.ok(keys.length > 0, `${file} should use translations`);
    for (const key of keys) {
      assert.equal(typeof lookup(en, key as string), "string", `en is missing ${key} (${file})`);
      assert.equal(typeof lookup(zh, key as string), "string", `zh-CN is missing ${key} (${file})`);
    }
  }
});

test("group execution status copy is complete in both locales and the old refusal is gone", () => {
  for (const tree of [en, zh]) {
    assert.equal(typeof lookup(tree, "selection.groupResize"), "string");
    assert.equal(typeof lookup(tree, "groupExecution.status.queued"), "string");
    assert.equal(typeof lookup(tree, "groupExecution.status.blocked"), "string");
    assert.equal(lookup(tree, "groupExecution.unsupported"), undefined);
  }
});
