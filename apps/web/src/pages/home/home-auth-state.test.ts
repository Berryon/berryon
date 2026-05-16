import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const homeSource = readFileSync(resolve(import.meta.dirname, "./index.tsx"), "utf8");
const homeContentSource = readFileSync(
  resolve(import.meta.dirname, "./home-page-content.tsx"),
  "utf8",
);
const recentProjectsSource = readFileSync(
  resolve(import.meta.dirname, "./recent-projects-section.tsx"),
  "utf8",
);
const useProjectsSource = readFileSync(
  resolve(import.meta.dirname, "../../hooks/use-projects.ts"),
  "utf8",
);

test("signed-out home uses the same home content instead of a separate public hero", () => {
  assert.doesNotMatch(homeSource, /function PublicHomePage/);
  assert.match(homeSource, /<HomePageContent isAuthenticated=\{Boolean\(session\)\} \/>/);
});

test("home skips private project fetching while signed out", () => {
  assert.match(useProjectsSource, /options\?: \{ enabled\?: boolean \}/);
  assert.match(homeContentSource, /useProjects\(1, 10, \{\s*enabled: isAuthenticated,\s*\}\)/);
});

test("signed-out project actions on home route through login", () => {
  assert.match(homeContentSource, /navigate\(ROUTES\.LOGIN, \{ state: \{ from: location \} \}\)/);
  assert.match(recentProjectsSource, /signedOutTitle/);
  assert.match(recentProjectsSource, /signedOutDescription/);
});

test("signed-out marketing launch intent remains in the URL until login", () => {
  assert.match(homeContentSource, /if \(!isAuthenticated\) \{\s*return;\s*\}/);
  assert.match(
    homeContentSource,
    /consumedMarketingIntent\.current = true;\s*navigate\(ROUTES\.HOME/,
  );
});
