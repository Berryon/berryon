import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  ALLOW_DELETIONS_LABEL,
  deletionAllowed,
  parseDeletedFiles,
  readPrLabels,
} from "./check-pr-deletions";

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
  assert.equal(
    deletionAllowed({
      env: { GITHUB_ACTIONS: "true", ALLOW_DELETIONS: "1", PR_LABELS: ALLOW_DELETIONS_LABEL },
      labels: [],
    }),
    false,
  );
});

test("uses current labels, including an empty list, and falls back when gh fails", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pr-labels-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const eventPath = join(dir, "event.json");
  writeFileSync(
    eventPath,
    JSON.stringify({ pull_request: { labels: [{ name: "allow-deletions" }] } }),
  );
  writeFileSync(
    join(dir, "gh"),
    [
      "#!/bin/sh",
      'test "$*" = "api --paginate repos/org/repo/issues/123/labels --jq .[].name" || exit 1',
      'test "$GH_TOKEN" = "$GITHUB_TOKEN" || exit 1',
      'printf "%s" "$RESULT"',
      'exit "$STATUS"',
    ].join("\n"),
    { mode: 0o700 },
  );
  const env = {
    PATH: dir,
    PR_NUMBER: "123",
    GITHUB_TOKEN: "fixture",
    GITHUB_REPOSITORY: "org/repo",
    GITHUB_EVENT_PATH: eventPath,
    STATUS: "0",
  };
  assert.deepEqual(readPrLabels({ ...env, RESULT: "bug\nallow-deletions\n" }), [
    "bug",
    "allow-deletions",
  ]);
  assert.deepEqual(readPrLabels(env), []);
  assert.deepEqual(readPrLabels({ ...env, STATUS: "1" }), ["allow-deletions"]);
});
