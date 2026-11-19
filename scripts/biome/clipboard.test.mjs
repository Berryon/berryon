import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

const biome = createRequire(import.meta.url).resolve("@biomejs/biome/bin/biome");

test("Web clipboard lint catches discarded results and keeps handled calls", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "berryon-clipboard-lint-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const fixtures = {
    "apps/web/src/bare.ts": "navigator.clipboard.writeText(text);",
    "apps/web/src/discarded.ts": "void navigator.clipboard.writeText(text);",
    "apps/web/src/fulfilled-only.ts": "navigator.clipboard.writeText(text).then(onSuccess);",
    "apps/web/marketing/fulfilled-only.tsx":
      "void navigator.clipboard.writeText(text).then(onSuccess);",
    "apps/web/src/legacy.ts": 'document.execCommand("copy");',
    "apps/web/src/legacy-single-quoted.ts": "document.execCommand('copy');",
    "apps/web/src/handled.ts": `
      await navigator.clipboard.writeText(text);
      void navigator.clipboard.writeText(text).then(onSuccess, onFailure);
      navigator.clipboard.writeText(text).then(onSuccess, onFailure);
      navigator.clipboard.writeText(text).catch(onFailure);
      void navigator.clipboard.writeText(text).then(onSuccess).catch(onFailure);
      if (!document.execCommand("copy")) onFailure();
      return navigator.clipboard.writeText(text);`,
    "apps/web/src/lookalikes.ts": `
      const note = "navigator.clipboard.writeText(text)";
      // navigator.clipboard.writeText(text);
      otherClipboard.writeText(text);
      document.execCommand("bold");`,
    "apps/api/src/outside-web.ts": "navigator.clipboard.writeText(text);",
  };
  copyFileSync(new URL("../../biome.json", import.meta.url), join(cwd, "biome.json"));
  mkdirSync(join(cwd, "scripts/biome"), { recursive: true });
  copyFileSync(
    new URL("clipboard.grit", import.meta.url),
    join(cwd, "scripts/biome/clipboard.grit"),
  );
  for (const [file, body] of Object.entries(fixtures)) {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `export async function copy(text: string) { ${body} }\n`);
  }

  const result = spawnSync(
    process.execPath,
    [biome, "lint", "--only=plugin", "--reporter=json", ...Object.keys(fixtures)],
    { cwd, encoding: "utf8", timeout: 5000 },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr);
  const { diagnostics } = JSON.parse(result.stdout);
  for (const diagnostic of diagnostics) {
    assert.equal(diagnostic.category, "plugin");
    assert.equal(diagnostic.severity, "error");
  }
  assert.deepEqual(
    diagnostics.map(({ location }) => location.path).sort(),
    [
      "apps/web/src/bare.ts",
      "apps/web/src/discarded.ts",
      "apps/web/src/fulfilled-only.ts",
      "apps/web/marketing/fulfilled-only.tsx",
      "apps/web/src/legacy.ts",
      "apps/web/src/legacy-single-quoted.ts",
    ].sort(),
  );
});
