import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import test from "node:test";

const SRC = resolve(import.meta.dirname, "..");
const INDIVIDUAL_TRANSFORMS = new Set(["translate", "rotate", "scale"]);

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return cssFiles(path);
    return entry.name.endsWith(".css") ? [path] : [];
  });
}

/**
 * Every declaration block, as `[selector context, own property names]`. A brace-depth scan, so a
 * rule's own declarations are read even when it also holds nested rules (`.a { x: 1; &:hover {
 * … } y: 2 }`), and each nested rule is its own block.
 */
function declarationBlocks(css: string) {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: { selector: string; properties: string[] }[] = [];
  // One open block per depth: its selector and its own text, nested rules excluded.
  const stack: { selector: string; own: string }[] = [];
  let pending = "";
  for (const char of source) {
    if (char === "{") {
      // Text since the last `;`, `{` or `}` is this rule's selector; the rest is declarations.
      const split = pending.lastIndexOf(";");
      const parent = stack.at(-1);
      if (parent) parent.own += pending.slice(0, split + 1);
      stack.push({ selector: pending.slice(split + 1).trim(), own: "" });
      pending = "";
    } else if (char === "}") {
      const block = stack.pop();
      if (block) {
        const own = `${block.own}${pending}`;
        blocks.push({
          selector: block.selector,
          properties: Array.from(own.matchAll(/(?:^|;)\s*([a-z-]+)\s*:/g), (prop) => prop[1]),
        });
      }
      pending = "";
    } else pending += char;
  }
  return blocks.filter(({ properties }) => properties.length > 0);
}

test("declarationBlocks reads each rule's own properties, nested or not", () => {
  assert.deepEqual(
    declarationBlocks(
      "/* x { transform: none } */ @media (width > 1px) { .a:hover { translate: none; color: red } }",
    ),
    [{ selector: ".a:hover", properties: ["translate", "color"] }],
  );
  // Nested rules are blocks of their own, and the parent still owns the declarations on either
  // side of them: `.b` pairs `translate` with `transform` across its `&:hover` rule.
  assert.deepEqual(
    declarationBlocks(
      ".b { translate: none; &:hover { scale: 1; transform: none } transform: none; .c { top: 0 } }",
    ),
    [
      { selector: "&:hover", properties: ["scale", "transform"] },
      { selector: ".c", properties: ["top"] },
      { selector: ".b", properties: ["translate", "transform"] },
    ],
  );
});

// Lightning CSS (Vite's production CSS minifier) treats `transform` as overriding `translate`,
// `rotate` and `scale` in the same rule and drops them: `translate: none; transform: none` builds
// to `transform: none`. Dev keeps both, so the bug only shows in production. The node-canvas
// fullscreen dialogs shipped off-screen this way (the shared Dialog centers with `translate`).
test("no CSS rule pairs `transform` with an individual transform property", () => {
  const offenders = cssFiles(SRC).flatMap((file) =>
    declarationBlocks(readFileSync(file, "utf8"))
      .filter(
        ({ properties }) =>
          properties.includes("transform") &&
          properties.some((property) => INDIVIDUAL_TRANSFORMS.has(property)),
      )
      .map(({ selector }) => `${relative(SRC, file)}: ${selector}`),
  );
  assert.deepEqual(offenders, []);
});
