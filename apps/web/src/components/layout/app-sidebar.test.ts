import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("app sidebar shows the beta badge next to the Berryon logo in expanded mode", () => {
  const source = readFileSync(resolve(import.meta.dirname, "app-sidebar.tsx"), "utf8");
  const enLocale = readFileSync(resolve(import.meta.dirname, "../../locales/en/app.ts"), "utf8");
  const zhLocale = readFileSync(resolve(import.meta.dirname, "../../locales/zh-CN/app.ts"), "utf8");

  assert.match(source, /import \{ BetaBadge \} from "@\/components\/common\/beta-badge"/);
  assert.match(source, /<Logo size="lg" \/>/);
  assert.match(source, /<BetaBadge label=\{t\("sidebar\.betaLabel"\)\} className="shrink-0" \/>/);
  assert.match(enLocale, /betaLabel: "Beta"/);
  assert.match(zhLocale, /betaLabel: "Beta"/);
});
