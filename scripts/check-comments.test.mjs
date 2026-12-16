import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { measure, regressions } from "./check-comments.mjs";

test("parses JSX, Unicode, URLs and literals", () => {
  const text = 'const x="中文 https://example.com"; const y=<div>{/* title */}</div>; // note';
  assert.deepEqual(measure("a.tsx", text), { count: 2, lines: 2 });
  assert.deepEqual(measure("a.ts", 'const t="/* x */";\n/* a\nb */'), { count: 1, lines: 2 });
  assert.throws(() => measure("bad.ts", "const = ;"), /bad\.ts/);
});

test("keeps machine directives separate from prose", () => {
  const text =
    '/// <reference types="node" />\n// @ts-expect-error reason\n// cdn-image-ok: blob\n/** @deprecated use b */\n// TODO investigate';
  assert.deepEqual(measure("cli.mjs", "#!/usr/bin/env node\n/* sql */"), { count: 0, lines: 0 });
  assert.deepEqual(measure("a.ts", text), { count: 1, lines: 1 });
  assert.deepEqual(measure("a.ts", "// @ts-ignore reason\n// @ts-nocheck reason"), {
    count: 2,
    lines: 2,
  });
});

function repository(t) {
  const cwd = mkdtempSync(join(tmpdir(), "berryon-comments-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  const put = (file, s) => writeFileSync(join(cwd, file), s);
  git("init", "-q");
  put("a.ts", "// first\nconst a=1;\n");
  put("b.ts", "const b=2;\n");
  put("block.ts", "/* one */\nconst n=0;\n");
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.org",
    "-c",
    "commit.gpgsign=false",
    "-c",
    "core.hooksPath=/dev/null",
    "commit",
    "-qm",
    "base",
  );
  return { cwd, git, put };
}

test("compares each file with Git including renames, new and untracked files", (t) => {
  const { cwd, git, put } = repository(t);
  renameSync(join(cwd, "a.ts"), join(cwd, "a #1.ts"));
  git("add", "-A");
  assert.deepEqual(regressions("HEAD", cwd), []);
  put("block.ts", "/* one\ntwo */\nconst n=0;\n");
  assert.deepEqual(regressions("HEAD", cwd), ["block.ts: comments 1 → 1, lines 1 → 2"]);
  put("block.ts", "/* edit */\nconst n=0;\n");
  assert.deepEqual(regressions("HEAD", cwd), []);
  put("a #1.ts", "const a=1;\n");
  put("b.ts", "const b=2; // extra\n");
  put("new.tsx", "const n=<p>{/* new */}</p>;\n");
  put("unrelated.generated.ts", "// generated\n");
  const found = regressions("HEAD", cwd);
  assert.equal(found.length, 2);
  assert.match(found.join(" "), /b\.ts: comments 0 → 1/);
  assert.match(found.join(" "), /new\.tsx: comments 0 → 1/);
  git("add", "-A");
  assert.equal(regressions("HEAD", cwd).length, 2);
});

test("CSS checks include embedded comments but exclude strings, URLs and licenses", () => {
  const css =
    '/*! @license MIT */ .a::after { content:"/* fake */"; background:url(https://example.com/icon); color: /* red */ red; }';
  assert.deepEqual(measure("test.css", css), { count: 1, lines: 1 });
  assert.throws(() => measure("test.css", "a { /* broken"), /Unclosed comment/);
});

test("staged checks read the index even when the worktree differs", (t) => {
  const { cwd, git, put } = repository(t);
  put("b.ts", "// extra\nconst b=2;\n");
  put("new.css", "a { color: red; /* new */ }\n");
  git("add", "-A");
  put("b.ts", "const b=2;\n");
  put("new.css", "a { color: red; }\n");
  put("untracked.ts", "// new\n");
  const staged = regressions("HEAD", cwd, { staged: true });
  assert.equal(staged.length, 2);
  assert.match(staged[0], /^b.ts: comments/);
  assert.match(staged[1], /^new.css: comments/);
  assert.deepEqual(regressions("HEAD", cwd), ["untracked.ts: comments 0 → 1, lines 0 → 1"]);
  git("add", "b.ts", "new.css");
  put("b.ts", "// extra\nconst b=2;\n");
  assert.deepEqual(regressions("HEAD", cwd, { staged: true }), []);
});

test("rejects newly introduced debt markers, missing references and decorative dividers even at equal counts", (t) => {
  const { cwd, put, git } = repository(t);
  for (const [comment, reason] of [
    ["TODO fix this", /issue/],
    ["FIXME later", /issue/],
    ["HACK workaround", /issue/],
    ["----- helpers -----", /separator/],
    ["See docs/missing.md.", /Missing repository/],
    ["参考：docs/missing.md。", /Missing repository/],
    ["参见（docs/missing.md），谢谢。", /Missing repository/],
    ["biome-ignore lint/style/foo", /reason/],
    ["@ts-expect-error", /reason/],
    ["cdn-image-ok:", /reason/],
    ["eslint-disable-next-line no-alert", /reason/],
  ]) {
    put("a.ts", `// ${comment}\nconst a=1;\n`);
    const errors = regressions("HEAD", cwd);
    assert.equal(errors.length, 1, comment);
    assert.match(errors[0], reason);
  }
  put("a.ts", "// TODO #25 see docs/example.md\nconst a=1;\n");
  git("add", "a.ts");
  assert.match(regressions("HEAD", cwd, { staged: true })[0], /docs\/example.md/);
  put("a.ts", "// TODO #25 address linked ticket\nconst a=1;\n");
  assert.deepEqual(regressions("HEAD", cwd), []);
});

test("resolves references against the selected snapshot, including partial commits", (t) => {
  const { cwd, put, git } = repository(t);
  mkdirSync(join(cwd, "docs"));
  put("docs/ref.md", "reference");
  put("a.ts", "// See docs/ref.md\nconst a=1;\n");
  git("add", "a.ts");
  assert.deepEqual(regressions("HEAD", cwd), []);
  assert.match(regressions("HEAD", cwd, { staged: true })[0], /docs\/ref.md/);
  git("add", "docs/ref.md");
  rmSync(join(cwd, "docs/ref.md"));
  assert.deepEqual(regressions("HEAD", cwd, { staged: true }), []);
  assert.match(regressions("HEAD", cwd)[0], /docs\/ref.md/);
});

test("preserves legacy violations while warning on new redundant or long descriptions", (t) => {
  const { cwd, put, git } = repository(t);
  put("a.ts", "// TODO later\nconst a=1;\n");
  git("add", "a.ts");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.org",
    "-c",
    "commit.gpgsign=false",
    "-c",
    "core.hooksPath=/dev/null",
    "commit",
    "-qm",
    "legacy",
  );
  put("a.ts", "// TODO later\nconst a=2;\n");
  assert.deepEqual(regressions("HEAD", cwd), []);
  const messages = [];
  put("a.ts", "// Get name\nfunction getName(){}\n");
  put("block.ts", `/* ${"word ".repeat(81)}*/\nconst n=0;\n`);
  assert.deepEqual(regressions("HEAD", cwd, { warn: (m) => messages.push(m) }), []);
  assert.equal(messages.length, 2);
  assert.match(messages[0], /declaration name/);
  assert.match(messages[1], /ADR/);
});

test("resolves package-local scripts without accepting references to sibling workspaces", (t) => {
  const { cwd, git, put } = repository(t);
  mkdirSync(join(cwd, "apps/web/scripts"), { recursive: true });
  mkdirSync(join(cwd, "apps/api"), { recursive: true });
  put("apps/web/scripts/render.mjs", "export {};");
  for (const app of ["web", "api"]) {
    put(`apps/${app}/index.ts`, "// See scripts/render.mjs\n");
  }
  git("add", "apps");
  const failures = regressions("HEAD", cwd, { staged: true }).filter((s) =>
    s.includes("Missing repository"),
  );
  assert.deepEqual(failures, [
    "apps/api/index.ts:1: Missing repository reference: scripts/render.mjs",
  ]);
});

test("moving a file between workspaces rechecks only references the move broke", (t) => {
  const { cwd, git, put } = repository(t);
  mkdirSync(join(cwd, "apps/web/scripts"), { recursive: true });
  mkdirSync(join(cwd, "apps/api/scripts"), { recursive: true });
  put("apps/web/scripts/local.mjs", "export {};");
  put("apps/web/index.ts", "// TODO later\n// See scripts/legacy.mjs\n// See scripts/local.mjs\n");
  git("add", "apps");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.org",
    "-c",
    "commit.gpgsign=false",
    "-c",
    "core.hooksPath=/dev/null",
    "commit",
    "-qm",
    "workspace",
  );
  git("mv", "apps/web/index.ts", "apps/api/index.ts");
  const expected = ["apps/api/index.ts:3: Missing repository reference: scripts/local.mjs"];
  assert.deepEqual(regressions("HEAD", cwd), expected);
  assert.deepEqual(regressions("HEAD", cwd, { staged: true }), expected);
  put("apps/api/scripts/local.mjs", "export {};");
  assert.deepEqual(regressions("HEAD", cwd), []);
  assert.deepEqual(regressions("HEAD", cwd, { staged: true }), expected);
  git("add", "apps/api/scripts/local.mjs");
  assert.deepEqual(regressions("HEAD", cwd, { staged: true }), []);
});
