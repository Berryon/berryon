import assert from "node:assert/strict";
import test from "node:test";
import {
  canUseVideoWorkspace,
  getVideoWorkspaceAccess,
  parseVideoTab,
  resolveVideoTab,
} from "./video-workspace.ts";

test("Video requires a profile ID regardless of role or billing mode", () => {
  for (const profile of [
    { id: "admin", isAdmin: true },
    { id: "cloud", isAdmin: false, billingEnabled: true },
    { id: "self-host", isAdmin: false, billingEnabled: false },
  ]) {
    assert.equal(canUseVideoWorkspace(profile), true);
  }
  assert.equal(canUseVideoWorkspace({ id: "" }), false);
  assert.equal(canUseVideoWorkspace({}), false);
  assert.equal(canUseVideoWorkspace(null), false);
  assert.equal(canUseVideoWorkspace(undefined), false);
});

test("route access waits for the profile, lets Video users in and sends everyone else away", () => {
  assert.equal(getVideoWorkspaceAccess(undefined, true), "loading");
  assert.equal(getVideoWorkspaceAccess({ id: "user" }, false), "allowed");
  assert.equal(getVideoWorkspaceAccess({ id: "user" }, true), "loading");
  assert.equal(getVideoWorkspaceAccess(null, false), "denied");
  assert.equal(getVideoWorkspaceAccess({}, false), "denied");
  assert.equal(getVideoWorkspaceAccess(undefined, false), "denied");
});

test("only known tab values parse", () => {
  assert.equal(parseVideoTab("mine"), "mine");
  assert.equal(parseVideoTab("templates"), "templates");
  assert.equal(parseVideoTab("Mine"), null);
  assert.equal(parseVideoTab(""), null);
  assert.equal(parseVideoTab(null), null);
});

test("the Video page opens on My videos when the user has any, otherwise Templates", () => {
  const base = { requested: null, hasTemplateParam: false };
  assert.equal(resolveVideoTab({ ...base, myVideoCount: 3 }), "mine");
  assert.equal(resolveVideoTab({ ...base, myVideoCount: 1 }), "mine");
  assert.equal(resolveVideoTab({ ...base, myVideoCount: 0 }), "templates");
});

test("no tab is chosen while the count loads, and a failed count falls back to Templates", () => {
  const base = { requested: null, hasTemplateParam: false };
  assert.equal(resolveVideoTab({ ...base, myVideoCount: undefined }), null);
  assert.equal(
    resolveVideoTab({ ...base, myVideoCount: undefined, myVideosFailed: true }),
    "templates",
  );
});

test("an explicit tab wins, and a template deep link opens Templates without waiting", () => {
  assert.equal(
    resolveVideoTab({ requested: "templates", hasTemplateParam: false, myVideoCount: 5 }),
    "templates",
  );
  assert.equal(
    resolveVideoTab({ requested: "mine", hasTemplateParam: false, myVideoCount: 0 }),
    "mine",
  );
  assert.equal(
    resolveVideoTab({ requested: null, hasTemplateParam: true, myVideoCount: undefined }),
    "templates",
  );
  assert.equal(
    resolveVideoTab({ requested: "bogus", hasTemplateParam: false, myVideoCount: 2 }),
    "mine",
  );
});
