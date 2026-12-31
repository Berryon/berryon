import assert from "node:assert/strict";
import test from "node:test";
import type { UploadTransfer } from "./put-upload";
import { reportUploadTransfer } from "./upload-transfer-report";

const transfer: UploadTransfer = {
  kind: "image",
  bytes: 10,
  route: "relay",
  outcome: "ok",
  durationMs: 5,
};

test("a finished transfer is reported as is, and a failed report stays silent", async () => {
  const sent: unknown[] = [];
  await reportUploadTransfer(transfer, async (input) => sent.push(input));
  assert.deepEqual(sent, [{ json: transfer }]);
  await reportUploadTransfer(transfer, async () => {
    throw new Error("offline");
  });
});
