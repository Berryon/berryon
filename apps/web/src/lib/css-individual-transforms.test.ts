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

/** Declaration blocks with no nested rules, as `[selector context, property names]`. */
function declarationBlocks(css: string) {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return Array.from(source.matchAll(/([^{}]*)\{([^{}]*)\}/g), (match) => ({
    selector: match[1].trim(),
    properties: Array.from(match[2].matchAll(/(?:^|;)\s*([a-z-]+)\s*:/g), (prop) => prop[1]),
  }));
}

test("declarationBlocks reads properties of innermost rules only", () => {
  assert.deepEqual(
    declarationBlocks(
      "/* x { transform: none } */ @media (width > 1px) { .a:hover { translate: none; color: red } }",
    ),
    [{ selector: ".a:hover", properties: ["translate", "color"] }],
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
