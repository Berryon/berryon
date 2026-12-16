import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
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
});

test("compares each file with Git including renames, new and untracked files", (t) => {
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
