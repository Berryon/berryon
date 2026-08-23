import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const widgetSource = readFileSync(resolve(import.meta.dirname, "turnstile-widget.tsx"), "utf8");
const generationHeadersSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/generation-command-headers.ts"),
  "utf8",
);

test("Managed Turnstile waits for Cloudflare and protects the original generation request", () => {
  assert.match(widgetSource, /appearance: "interaction-only"/);
  assert.doesNotMatch(widgetSource, /setTimeout|verification timed out/);
  assert.match(generationHeadersSource, /"CF-Turnstile-Response": turnstileToken/);
  assert.doesNotMatch(generationHeadersSource, /generation-tickets|Generation-Ticket/);
});
