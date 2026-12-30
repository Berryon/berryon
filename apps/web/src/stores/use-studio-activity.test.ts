import assert from "node:assert/strict";
import test from "node:test";
import { useStudioActivity } from "./use-studio-activity";

test("the running task count starts at zero and follows Studio", () => {
  assert.equal(useStudioActivity.getState().activeTaskCount, 0);
  useStudioActivity.getState().setActiveTaskCount(3);
  assert.equal(useStudioActivity.getState().activeTaskCount, 3);
  useStudioActivity.getState().setActiveTaskCount(0);
  assert.equal(useStudioActivity.getState().activeTaskCount, 0);
});
