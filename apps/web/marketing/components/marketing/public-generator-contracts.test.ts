import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { checkPublicGeneratorContracts } from "../../../../../scripts/check-public-generators";
import { isMarketingTaskActive } from "./use-marketing-generation-task";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");

test("every public model/tool page slug is accepted by the shared API policy and every public generator enforces in-flight locking", () => {
  assert.doesNotThrow(() => checkPublicGeneratorContracts(repoRoot));
});

test("isMarketingTaskActive locks while task is queued, running, or restoring from storage, and unlocks on terminal states", () => {
  assert.equal(isMarketingTaskActive(null, null), false);
  assert.equal(isMarketingTaskActive("task-1", null), true);
  assert.equal(isMarketingTaskActive("task-1", { id: "task-1", status: "queued" } as never), true);
  assert.equal(isMarketingTaskActive("task-1", { id: "task-1", status: "running" } as never), true);
  assert.equal(
    isMarketingTaskActive("task-1", { id: "task-1", status: "succeeded" } as never),
    false,
  );
  assert.equal(isMarketingTaskActive("task-1", { id: "task-1", status: "failed" } as never), false);
  assert.equal(
    isMarketingTaskActive("task-1", { id: "task-1", status: "cancelled" } as never),
    false,
  );
});
