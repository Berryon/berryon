import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkUiPrimitives } from "./check-ui-primitives.ts";

function makeTempRepo(t: test.TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "berryon-ui-primitives-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFixture(root: string, relPath: string, content: string): void {
  const full = join(root, relPath);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, content, "utf8");
}

function seedValidUiPrimitives(root: string): void {
  writeFixture(
    root,
    "apps/web/src/components/ui/marketing-select.tsx",
    'export const cls = "h-11 rounded-xl px-4";',
  );
  writeFixture(
    root,
    "apps/web/src/components/ui/select.tsx",
    'export const cls = "pl-3 pr-4"; export const caret = "shrink-0";',
  );
  writeFixture(root, "scripts/check-ui-primitives.test.ts", "");
}

test("current repository passes checkUiPrimitives", () => {
  const repoRoot = join(import.meta.dirname, "..");
  assert.deepEqual(checkUiPrimitives(repoRoot), []);
});

test("checkUiPrimitives flags raw <select> across marketing and OSS public pages", (t) => {
  const root = makeTempRepo(t);
  seedValidUiPrimitives(root);
  writeFixture(
    root,
    "apps/web/src/pages/oss-releases.tsx",
    "export default function Page() { return <select><option>a</option></select>; }",
  );
  writeFixture(
    root,
    "apps/web/marketing/components/picker.tsx",
    "export function Picker() { return <select />; }",
  );
  const errors = checkUiPrimitives(root);
  assert.equal(errors.length, 2);
  assert.match(errors[0] ?? "", /picker\.tsx/);
  assert.match(errors[1] ?? "", /oss-releases\.tsx/);
});

test("checkUiPrimitives flags missing SelectTrigger caret inset", (t) => {
  const root = makeTempRepo(t);
  seedValidUiPrimitives(root);
  writeFixture(root, "apps/web/src/components/ui/select.tsx", 'export const cls = "px-2";');
  const errors = checkUiPrimitives(root);
  assert.equal(errors.length, 2);
  assert.match(errors[0] ?? "", /pl-3 pr-4/);
  assert.match(errors[1] ?? "", /shrink-0/);
});

test("workspace features inherit portal layering through shared primitives", (t) => {
  const root = makeTempRepo(t);
  seedValidUiPrimitives(root);
  const raw = 'import * as Menu from "@radix-ui/react-dropdown-menu";';
  writeFixture(root, "apps/web/src/components/ui/dropdown-menu.tsx", raw);
  writeFixture(
    root,
    "apps/web/src/pages/settings.tsx",
    'import { Dialog } from "@/components/ui/dialog";',
  );
  assert.deepEqual(checkUiPrimitives(root), []);
  writeFixture(root, "apps/web/src/components/canvas/bad.tsx", raw);
  const errors = checkUiPrimitives(root);
  assert.equal(errors.length, 1);
  assert.match(errors[0] ?? "", /canvas\/bad\.tsx/);
});

test("container overlays reject Tailwind z-index classes and accept numeric style.zIndex", (t) => {
  const root = makeTempRepo(t);
  seedValidUiPrimitives(root);
  writeFixture(
    root,
    "apps/web/src/components/canvas/good.tsx",
    'export function Good() { return <PopoverContent style={{ zIndex: 300 }} className="w-64" />; }',
  );
  assert.deepEqual(checkUiPrimitives(root), []);

  writeFixture(
    root,
    "apps/web/src/components/canvas/bad-num.tsx",
    'export function BadNum() { return <PopoverContent className="z-300 w-64" />; }',
  );
  writeFixture(
    root,
    "apps/web/src/components/canvas/bad-bracket.tsx",
    'export function BadBracket() { return <DialogContent className="z-[410] max-w-md" />; }',
  );
  const errors = checkUiPrimitives(root);
  assert.equal(errors.length, 2);
  assert.match(errors[0] ?? "", /z-\[410\].*bad-bracket\.tsx.*style=\{\{ zIndex \}\}/);
  assert.match(errors[1] ?? "", /z-300.*bad-num\.tsx.*style=\{\{ zIndex \}\}/);
});
