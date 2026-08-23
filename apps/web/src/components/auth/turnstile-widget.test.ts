import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const widgetSource = readFileSync(resolve(import.meta.dirname, "turnstile-widget.tsx"), "utf8");
const generationHeadersSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/generation-command-headers.ts"),
  "utf8",
);
const envSource = readFileSync(resolve(import.meta.dirname, "../../env.ts"), "utf8");

test("Turnstile stays disabled by default while retaining the guarded integration", () => {
  assert.match(widgetSource, /appearance: "interaction-only"/);
  assert.doesNotMatch(widgetSource, /setTimeout|verification timed out/);
  assert.match(envSource, /VITE_TURNSTILE_ENABLED/);
  assert.match(envSource, /default\("false"\)/);
  assert.match(generationHeadersSource, /env\.VITE_TURNSTILE_ENABLED/);
  assert.match(generationHeadersSource, /"CF-Turnstile-Response": turnstileToken/);
  assert.doesNotMatch(generationHeadersSource, /generation-tickets|Generation-Ticket/);
});
