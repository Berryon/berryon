import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("happy horse uses the Alibaba model icon", () => {
  const modelIcons = readFileSync(resolve(import.meta.dirname, "model-icons.ts"), "utf8");

  assert.match(modelIcons, /import Alibaba from "@lobehub\/icons\/es\/Alibaba"/);
  assert.match(modelIcons, /"happy-horse":\s*\{\s*Mono:\s*Alibaba,\s*Color:\s*Alibaba\.Color\s*\}/);
});
