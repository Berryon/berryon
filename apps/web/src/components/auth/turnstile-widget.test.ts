import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const widgetSource = readFileSync(resolve(import.meta.dirname, "turnstile-widget.tsx"), "utf8");
const generationHeadersSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/generation-command-headers.ts"),
  "utf8",
);
const canvasTopBarSource = readFileSync(
  resolve(import.meta.dirname, "../canvas/canvas-top-bar.tsx"),
  "utf8",
);
const agentClientSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/agent/agent-client.ts"),
  "utf8",
);
const userRouteSource = readFileSync(
  resolve(import.meta.dirname, "../../../../api/src/routes/user.ts"),
  "utf8",
);

test("admin generation reuses server-side clearance instead of a token per command", () => {
  assert.match(widgetSource, /appearance: "interaction-only"/);
  assert.doesNotMatch(widgetSource, /setTimeout|verification timed out/);
  assert.match(widgetSource, /generationClearancePromise/);
  assert.match(widgetSource, /generationClearanceExpiresAt/);
  assert.match(widgetSource, /fetchGenerationClearanceExpiry/);
  assert.match(widgetSource, /\/api\/turnstile\/generation/);
  assert.match(widgetSource, /left-1\/2 top-1\/2/);
  assert.match(generationHeadersSource, /env\.VITE_TURNSTILE_SITE_KEY/);
  assert.doesNotMatch(generationHeadersSource, /VITE_TURNSTILE_ENABLED/);
  assert.match(generationHeadersSource, /isGenerationTurnstileCanaryUser/);
  assert.match(generationHeadersSource, /options\.requireClearance/);
  assert.match(generationHeadersSource, /queryClient\.getQueryData/);
  assert.doesNotMatch(generationHeadersSource, /fetchQuery|api\.api\.user\.me/);
  assert.match(userRouteSource, /isAdmin: isAdminEmail\(session\.user\.email\)/);
  assert.match(generationHeadersSource, /ensureGenerationTurnstileClearance/);
  assert.match(canvasTopBarSource, /preloadGenerationTurnstile/);
  assert.doesNotMatch(generationHeadersSource, /CF-Turnstile-Response/);
  assert.doesNotMatch(generationHeadersSource, /generation-tickets|Generation-Ticket/);
  assert.doesNotMatch(agentClientSource, /generationCommandHeaders/);
  assert.match(agentClientSource, /requestGenerationClearance/);
});

test("successful generation verification removes the Turnstile widget", () => {
  assert.match(
    widgetSource,
    /verified = true;\s*generationClearanceExpiresAt = expiresAt;\s*cleanup\(\);\s*resolve\(\)/,
  );
});

test("a failed Turnstile script load can be retried", () => {
  const loaderSource = widgetSource.slice(
    widgetSource.indexOf("function loadTurnstileScript"),
    widgetSource.indexOf("async function verifyGenerationToken"),
  );

  assert.match(loaderSource, /scriptPromise\.catch/);
  assert.match(loaderSource, /turnstileScriptPromise = null/);
  assert.match(loaderSource, /script\.remove\(\)/);
});

test("successful generation verification removes its temporary widget", () => {
  const successStart = widgetSource.indexOf("void verifyGenerationToken");
  const successSource = widgetSource.slice(
    successStart,
    widgetSource.indexOf('"expired-callback"', successStart),
  );

  assert.match(
    successSource,
    /verified = true;\s*generationClearanceExpiresAt = expiresAt;\s*cleanup\(\);\s*resolve\(\);/,
  );
});

test("reset and unmount reject a pending Turnstile execution", () => {
  const resetSource = widgetSource.slice(
    widgetSource.indexOf("const reset = useCallback"),
    widgetSource.indexOf("const handleToken = useCallback"),
  );
  const effectSource = widgetSource.slice(
    widgetSource.indexOf("useEffect(() =>"),
    widgetSource.indexOf("useImperativeHandle("),
  );

  assert.match(resetSource, /rejectPendingExecution\("Turnstile verification reset"\)/);
  assert.match(effectSource, /void readyPromise\.catch/);
  assert.match(effectSource, /rejectPendingExecution\("Turnstile verification cancelled"\)/);
  assert.doesNotMatch(widgetSource, /["']retry["']\s*:/);
});
