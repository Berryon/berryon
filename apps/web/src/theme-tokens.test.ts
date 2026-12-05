import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("dark theme keeps popover token visually separated from background", () => {
  const css = readFileSync(resolve(import.meta.dirname, "./index.css"), "utf8");

  assert.equal(css.includes("--background: 240 8% 8%;"), true);
  assert.equal(css.includes("--popover: 240 7% 17%;"), true);
  assert.match(css, /\.dark\s*\{[^}]*--dialog: 240 4% 12%/);
});

test("public pages and embedded dark surfaces resolve their own theme tokens", () => {
  const css = readFileSync(resolve(import.meta.dirname, "./index.css"), "utf8");
  const publicCss = readFileSync(resolve(import.meta.dirname, "./marketing.css"), "utf8");
  const guide = readFileSync(
    resolve(import.meta.dirname, "./pages/public/canvas-guide.tsx"),
    "utf8",
  );
  const subscription = readFileSync(
    resolve(import.meta.dirname, "./components/common/subscription-dialog.tsx"),
    "utf8",
  );

  assert.match(css, /@theme inline\s*\{[^}]*--color-foreground: hsl\(var\(--foreground\)\)/);
  assert.match(publicCss, /:root\.marketing\s*\{[^}]*--foreground: 0 0% 10%/);
  assert.match(publicCss, /:root\.marketing\s*\{[^}]*--dialog: 0 0% 100%/);
  assert.match(subscription, /className="subscription-pricing dark [^"]*text-foreground"/);
  assert.match(subscription, /bg-\[var\(--subscription-background,#050506\)\]/);
  assert.match(
    publicCss,
    /\.marketing \.public-pricing \.subscription-pricing\s*\{[^}]*--subscription-background: #f7f5f0/,
  );
  assert.match(guide, /className="canvas-guide-page dark text-foreground"/);
});
