import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const notifierSource = readFileSync(resolve(import.meta.dirname, "update-notifier.tsx"), "utf8");
const entryClientSource = readFileSync(
  resolve(import.meta.dirname, "../../entry.client.tsx"),
  "utf8",
);
const errorBoundarySource = readFileSync(
  resolve(import.meta.dirname, "../error-boundary.tsx"),
  "utf8",
);
const viteConfigSource = readFileSync(
  resolve(import.meta.dirname, "../../../vite.config.ts"),
  "utf8",
);

test("app updates use a build-unique version and poll while the app remains open", () => {
  assert.match(viteConfigSource, /const builtAt = new Date\(\)\.toISOString\(\)/);
  assert.match(viteConfigSource, /const appVersion = builtAt/);
  assert.doesNotMatch(viteConfigSource, /return "dev"/);
  assert.match(
    notifierSource,
    /window\.setInterval\(checkForUpdate, APP_VERSION_CHECK_INTERVAL_MS\)/,
  );
  assert.match(notifierSource, /window\.clearInterval\(intervalId\)/);
});

test("app updates reload only after the user chooses to reload", () => {
  const componentDidCatch = errorBoundarySource.slice(
    errorBoundarySource.indexOf("componentDidCatch"),
    errorBoundarySource.indexOf("handleReload"),
  );

  assert.match(notifierSource, /onClick=\{\(\) => window\.location\.reload\(\)\}/);
  assert.doesNotMatch(entryClientSource, /window\.location\.reload/);
  assert.doesNotMatch(componentDidCatch, /window\.location\.reload/);
  assert.match(entryClientSource, /import \{ i18nReady \} from "\.\/i18n"/);
});
