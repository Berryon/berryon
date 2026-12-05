import assert from "node:assert/strict";
import test from "node:test";
import { projectSharingKeys } from "./use-project-sharing";

const access = { token: "a".repeat(32) };

test("invitation preview cache is scoped to the signed-in verified identity", () => {
  const anonymous = projectSharingKeys.invitation(access, {
    userId: null,
    emailVerified: false,
  });
  const unverified = projectSharingKeys.invitation(access, {
    userId: "user-1",
    emailVerified: false,
  });
  const verified = projectSharingKeys.invitation(access, {
    userId: "user-1",
    emailVerified: true,
  });
  const switchedAccount = projectSharingKeys.invitation(access, {
    userId: "user-2",
    emailVerified: true,
  });

  assert.notDeepEqual(anonymous, verified);
  assert.notDeepEqual(unverified, verified);
  assert.notDeepEqual(verified, switchedAccount);
  assert.deepEqual(
    verified.slice(0, projectSharingKeys.invitationAccess(access).length),
    projectSharingKeys.invitationAccess(access),
  );
});

test("owner settings and shared projects are isolated between accounts", () => {
  const settings = projectSharingKeys.settings("project-1", { userId: "user-1" });
  const sharedList = projectSharingKeys.sharedList({ userId: "user-1", emailVerified: true });

  assert.notDeepEqual(settings, projectSharingKeys.settings("project-1", { userId: "user-2" }));
  assert.notDeepEqual(
    sharedList,
    projectSharingKeys.sharedList({ userId: "user-2", emailVerified: true }),
  );
  assert.notDeepEqual(
    projectSharingKeys.sharedList({ userId: "user-1", emailVerified: false }),
    sharedList,
  );
  assert.deepEqual(
    settings.slice(0, projectSharingKeys.settingsProject("project-1").length),
    projectSharingKeys.settingsProject("project-1"),
  );
  assert.deepEqual(
    sharedList.slice(0, projectSharingKeys.sharedLists().length),
    projectSharingKeys.sharedLists(),
  );
});
