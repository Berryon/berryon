import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const homeSource = readFileSync(resolve(import.meta.dirname, "./index.tsx"), "utf8");
const homeContentSource = readFileSync(
  resolve(import.meta.dirname, "./home-page-content.tsx"),
  "utf8",
);
const useProjectsSource = readFileSync(
  resolve(import.meta.dirname, "../../hooks/use-projects.ts"),
  "utf8",
);

test("signed-out home uses the same home content without blocking initial paint on session loading", () => {
  assert.doesNotMatch(homeSource, /function PublicHomePage/);
  assert.doesNotMatch(homeSource, /<LoadingScreen/);
  assert.match(
    homeSource,
    /<HomePageContent isAuthenticated=\{Boolean\(session\)\} isSessionPending=\{isPending\} \/>/,
  );
});

test("home skips private project fetching while signed out", () => {
  assert.match(useProjectsSource, /options\?: \{ enabled\?: boolean \}/);
  assert.match(homeContentSource, /useProjects\(1, 10, \{\s*enabled: isAuthenticated,\s*\}\)/);
});

test("signed-out project actions on home route through login", () => {
  assert.match(homeContentSource, /navigate\(ROUTES\.LOGIN, \{ state: \{ from: location \} \}\)/);
});

test("recent projects are auth-gated without hiding the signed-in empty state", () => {
  assert.match(homeContentSource, /const shouldShowRecentProjects = isAuthenticated;/);
  assert.match(
    homeContentSource,
    /shouldShowRecentProjects && (?:\(\s*)?<RecentProjectsSection\s+recentProjects=\{recentProjects\}/,
  );
});

test("home hides canvas starter cases while the entrypoint is paused", () => {
  assert.doesNotMatch(homeContentSource, /<CanvasStarterCasesSection/);
});

test("home no longer reserves the prompt's eye-line for a Showcase banner", () => {
  assert.doesNotMatch(homeContentSource, /ShowcaseEntryCard/);
});

test("signed-out home retains the launch URL until authenticated and both login paths pass their location", () => {
  assert.match(
    homeContentSource,
    /if \(isAuthenticated\) \{\s*search\.delete\("intent"\);\s*search\.delete\(HOME_RESUME_QUERY\);\s*\} else \{[^}]+search\.set\(HOME_RESUME_QUERY, "1"\);/,
  );
  assert.equal(
    [...homeSource.matchAll(/<Link to=\{ROUTES\.LOGIN\} state=\{\{ from: location \}\}/g)].length,
    2,
  );
});
