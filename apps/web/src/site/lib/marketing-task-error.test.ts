import assert from "node:assert/strict";
import test from "node:test";
import { marketingTaskErrorMessage } from "./marketing-task-error";

const copy = { failed: "Failed", contentPolicy: "Content review", cancelled: "Cancelled" };

test("content review failures use the content review copy", () => {
  for (const errorCode of ["PROVIDER_CONTENT_POLICY", "generation_output_blocked"]) {
    assert.equal(
      marketingTaskErrorMessage({ status: "failed", errorCode }, copy),
      copy.contentPolicy,
    );
  }
});

test("other failures use generic copy and never provider text", () => {
  assert.equal(
    marketingTaskErrorMessage({ status: "failed", errorCode: "PROVIDER_EXECUTION_FAILED" }, copy),
    copy.failed,
  );
  assert.equal(marketingTaskErrorMessage({ status: "failed", errorCode: null }, copy), copy.failed);
  assert.equal(
    marketingTaskErrorMessage(
      { status: "failed", errorCode: "PROVIDER_CONTENT_POLICY" },
      {
        failed: "Failed",
      },
    ),
    "Failed",
  );
});

test("cancelled tasks use cancelled copy when it exists", () => {
  assert.equal(marketingTaskErrorMessage({ status: "cancelled" }, copy), copy.cancelled);
  assert.equal(marketingTaskErrorMessage({ status: "cancelled" }, { failed: "Failed" }), "Failed");
});
