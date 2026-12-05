import assert from "node:assert/strict";
import test from "node:test";
import { nodeFlow as nodeFlowEn } from "../locales/en/node-flow";
import { projects as projectsEn } from "../locales/en/projects";
import { nodeFlow as nodeFlowZh } from "../locales/zh-CN/node-flow";
import { projects as projectsZh } from "../locales/zh-CN/projects";
import {
  beginProjectAction,
  createProjectAction,
  createProjectActionStore,
  deleteProjectAction,
  failProjectAction,
  getProjectActionError,
  getRetryAction,
  isProjectActionPending,
  moveProjectAction,
  PROJECT_NAME_MAX_LENGTH,
  projectActionTargetsProject,
  renameProjectAction,
  settleProjectAction,
  validateProjectFolderMove,
  validateProjectName,
} from "./project-action-state";

const target = { id: "project-1", name: "Original name" };

test("validateProjectName trims, rejects empty and overlong names", () => {
  assert.deepEqual(validateProjectName("  Renamed  "), { ok: true, name: "Renamed" });
  assert.deepEqual(validateProjectName("   "), { ok: false, reason: "empty" });
  assert.deepEqual(validateProjectName(""), { ok: false, reason: "empty" });
  const max = "x".repeat(PROJECT_NAME_MAX_LENGTH);
  assert.deepEqual(validateProjectName(max), { ok: true, name: max });
  assert.deepEqual(validateProjectName(`${max}x`), { ok: false, reason: "too-long" });
});

test("validateProjectName rejects unchanged names after trimming", () => {
  assert.deepEqual(validateProjectName("Original name", target.name), {
    ok: false,
    reason: "unchanged",
  });
  assert.deepEqual(validateProjectName("  Original name  ", target.name), {
    ok: false,
    reason: "unchanged",
  });
  assert.deepEqual(validateProjectName("New name", target.name), {
    ok: true,
    name: "New name",
  });
});

test("create action snapshots its payload for retry", () => {
  const payload = { name: "Untitled", isPublic: false };
  const action = createProjectAction(payload);
  payload.name = "Mutated later";
  assert.deepEqual(action, {
    kind: "create",
    payload: { name: "Untitled", isPublic: false },
  });
});

test("rename and delete actions snapshot the target identity", () => {
  const original = { id: "project-1", name: "Original name" };
  const rename = renameProjectAction(original, "Renamed");
  const remove = deleteProjectAction(original);
  original.name = "Renamed elsewhere";
  assert.deepEqual(rename, {
    kind: "rename",
    target: { id: "project-1", name: "Original name" },
    payload: { name: "Renamed" },
  });
  assert.deepEqual(remove, {
    kind: "delete",
    target: { id: "project-1", name: "Original name" },
  });
});

test("failed action keeps its snapshot so retry reuses the same payload", () => {
  const action = renameProjectAction(target, "Retry name");
  const pending = beginProjectAction(action);
  assert.equal(isProjectActionPending(pending), true);
  assert.equal(getRetryAction(pending), null);
  assert.equal(getProjectActionError(pending), null);

  const failed = failProjectAction(pending, "network down");
  assert.equal(isProjectActionPending(failed), false);
  assert.deepEqual(getProjectActionError(failed), {
    action,
    message: "network down",
  });

  const retry = getRetryAction(failed);
  assert.deepEqual(retry, action);
  assert.deepEqual(retry, {
    kind: "rename",
    target: { id: "project-1", name: "Original name" },
    payload: { name: "Retry name" },
  });
});

test("delete failure keeps the same project target for retry", () => {
  const action = deleteProjectAction(target);
  const failed = failProjectAction(beginProjectAction(action), "delete failed");
  const retry = getRetryAction(failed);
  assert.deepEqual(retry, action);
  assert.equal(retry !== null && retry.kind === "delete" && retry.target.id, "project-1");
});

test("success settles to idle and clears retry state", () => {
  const failed = failProjectAction(
    beginProjectAction(createProjectAction({ name: "Untitled", isPublic: false })),
    "create failed",
  );
  const settled = settleProjectAction();
  assert.deepEqual(settled, { status: "idle" });
  assert.equal(getRetryAction(settled), null);
  assert.equal(getProjectActionError(settled), null);
  assert.equal(isProjectActionPending(settled), false);
  assert.deepEqual(getRetryAction(failed)?.kind, "create");
});

test("failing a non-pending state is a no-op", () => {
  const idle = settleProjectAction();
  assert.deepEqual(failProjectAction(idle, "late error"), idle);
  const pending = beginProjectAction(deleteProjectAction(target));
  const failedOnce = failProjectAction(pending, "first error");
  assert.deepEqual(failProjectAction(failedOnce, "second error"), failedOnce);
});

test("projectActionTargetsProject matches non-create targets only", () => {
  assert.equal(projectActionTargetsProject(renameProjectAction(target, "New"), "project-1"), true);
  assert.equal(projectActionTargetsProject(deleteProjectAction(target), "project-1"), true);
  assert.equal(projectActionTargetsProject(renameProjectAction(target, "New"), "project-2"), false);
  assert.equal(
    projectActionTargetsProject(
      createProjectAction({ name: "Untitled", isPublic: false }),
      "project-1",
    ),
    false,
  );
});

test("action store keeps failed snapshots across component remounts", () => {
  let clock = 1_000;
  const store = createProjectActionStore(() => clock);
  const scope = "project:project-1";
  assert.deepEqual(store.get(scope).state, { status: "idle" });

  const action = deleteProjectAction(target);
  store.set(scope, beginProjectAction(action));
  assert.equal(store.get(scope).state.status, "pending");
  clock = 2_000;
  store.set(scope, failProjectAction(store.get(scope).state, "delete failed"));
  const failedEntry = store.get(scope);
  assert.equal(failedEntry.updatedAt, 2_000);
  assert.deepEqual(getRetryAction(failedEntry.state), action);

  store.set(scope, settleProjectAction());
  assert.deepEqual(store.get(scope).state, { status: "idle" });
});

test("action store notifies subscribers only for real state changes", () => {
  const store = createProjectActionStore(() => 5);
  let notifications = 0;
  const unsubscribe = store.subscribe(() => {
    notifications += 1;
  });
  const pending = beginProjectAction(createProjectAction({ name: "Untitled", isPublic: false }));
  store.set("create", pending);
  store.set("create", pending);
  store.set("create", settleProjectAction());
  store.set("create", settleProjectAction());
  assert.equal(notifications, 2);
  unsubscribe();
  store.set("create", pending);
  assert.equal(notifications, 2);
});

test("scopes isolate create and per-project actions", () => {
  const store = createProjectActionStore(() => 10);
  store.set(
    "create",
    beginProjectAction(createProjectAction({ name: "Untitled", isPublic: false })),
  );
  store.set("project:project-1", beginProjectAction(deleteProjectAction(target)));
  assert.equal(store.get("create").state.status, "pending");
  assert.equal(store.get("project:project-1").state.status, "pending");
  assert.equal(store.get("project:project-2").state.status, "idle");
});

test("project action copy exists in both locales", () => {
  for (const locale of [projectsEn, projectsZh]) {
    for (const key of [
      "actionsLabel",
      "rename",
      "delete",
      "cancel",
      "nameLabel",
      "namePlaceholder",
      "renameFailed",
      "deleteFailed",
      "retry",
      "newProject",
      "creating",
      "createFailed",
      "createFlowFailed",
      "moveToFolder",
      "moveDialogTitle",
      "chooseFolder",
      "folderMoveFailed",
      "folderLoadFailed",
      "folderMoved",
    ] as const) {
      assert.equal(typeof locale.page[key], "string", key);
    }
    assert.equal(typeof locale.page.deleteConfirm.title, "string");
    assert.match(locale.page.moveDialogTitle, /\{\{name\}\}/);
    assert.match(locale.page.deleteNamedDescription, /\{\{name\}\}/);
    assert.equal(typeof locale.home.untitled, "string");
  }
  assert.equal(typeof nodeFlowEn.newProject, "string");
  assert.equal(typeof nodeFlowZh.newProject, "string");
});

test("validateProjectFolderMove rejects moves to the current folder target", () => {
  assert.deepEqual(validateProjectFolderMove(null, null), { ok: false, reason: "unchanged" });
  assert.deepEqual(validateProjectFolderMove(undefined, null), {
    ok: false,
    reason: "unchanged",
  });
  const folderId = "11111111-1111-4111-8111-111111111111";
  assert.deepEqual(validateProjectFolderMove(folderId, folderId), {
    ok: false,
    reason: "unchanged",
  });
  assert.deepEqual(validateProjectFolderMove(undefined, undefined), {
    ok: false,
    reason: "unchanged",
  });
  assert.deepEqual(validateProjectFolderMove(null, folderId), { ok: true, folderId });
  assert.deepEqual(validateProjectFolderMove(folderId, null), { ok: true, folderId: null });
});

test("moveProjectAction snapshots the project and target folder", () => {
  const project = { id: "project-1", name: "Original name", folderId: null as string | null };
  const folderId = "22222222-2222-4222-8222-222222222222";
  const action = moveProjectAction(project, folderId);
  project.name = "Mutated later";
  project.folderId = folderId;
  assert.deepEqual(action, {
    kind: "move",
    target: { id: "project-1", name: "Original name" },
    payload: { folderId },
  });

  assert.deepEqual(moveProjectAction({ id: "project-2", name: "Other" }, null), {
    kind: "move",
    target: { id: "project-2", name: "Other" },
    payload: { folderId: null },
  });
});

test("failed move keeps the same project/target snapshot for retry", () => {
  const action = moveProjectAction(
    { id: "project-1", name: "Original name", folderId: null },
    "33333333-3333-4333-8333-333333333333",
  );
  const failed = failProjectAction(beginProjectAction(action), "move failed");
  assert.deepEqual(getProjectActionError(failed), { action, message: "move failed" });
  assert.deepEqual(getRetryAction(failed), action);
  assert.deepEqual(
    getRetryAction(failed),
    moveProjectAction(
      { id: "project-1", name: "Original name" },
      "33333333-3333-4333-8333-333333333333",
    ),
  );
  assert.deepEqual(settleProjectAction(), { status: "idle" });
});

test("move actions target their own project in the shared store scope", () => {
  const store = createProjectActionStore(() => 20);
  const scope = "project:project-1";
  const action = moveProjectAction({ id: "project-1", name: "Original name" }, null);
  store.set(scope, beginProjectAction(action));
  assert.equal(store.get(scope).state.status, "pending");
  const failed = failProjectAction(store.get(scope).state, "folder move failed");
  store.set(scope, failed);
  assert.deepEqual(getRetryAction(store.get(scope).state), action);
  assert.equal(projectActionTargetsProject(action, "project-1"), true);
  assert.equal(projectActionTargetsProject(action, "project-2"), false);
});
