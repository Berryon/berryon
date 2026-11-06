import assert from "node:assert/strict";
import test from "node:test";
import { ALLOW_DELETIONS_LABEL, deletionAllowed, parseDeletedFiles } from "./check-pr-deletions";

test("parses deleted files from git name-status output", () => {
  assert.deepEqual(parseDeletedFiles("D\tapps/web/a.ts\nD\tapps/web/b.tsx\n"), [
    "apps/web/a.ts",
    "apps/web/b.tsx",
  ]);
  assert.deepEqual(parseDeletedFiles(""), []);
});

test("acknowledges deletions only through the explicit label or environment flag", () => {
  assert.equal(deletionAllowed({ env: {}, labels: [] }), false);
  assert.equal(deletionAllowed({ env: {}, labels: ["bug"] }), false);
  assert.equal(deletionAllowed({ env: {}, labels: [ALLOW_DELETIONS_LABEL] }), true);
  assert.equal(deletionAllowed({ env: {}, labels: ["  Allow-Deletions  "] }), true);
  assert.equal(deletionAllowed({ env: {}, labels: ["feature"] }), false);
  assert.equal(deletionAllowed({ env: { ALLOW_DELETIONS: "1" }, labels: [] }), true);
  assert.equal(deletionAllowed({ env: { ALLOW_DELETIONS: "0" }, labels: [] }), false);
  assert.equal(deletionAllowed({ env: { PR_LABELS: "a,allow-deletions" }, labels: [] }), true);
  assert.equal(deletionAllowed({ env: { PR_LABELS: "a,b" }, labels: [] }), false);
});
