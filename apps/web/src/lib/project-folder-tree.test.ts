import assert from "node:assert/strict";
import test from "node:test";
import type { ProjectFolder } from "@repo/shared";
import {
  buildProjectFolderTree,
  compareProjectFolders,
  createProjectFolderDialogController,
  isProjectFolderInSubtree,
  projectFolderById,
  projectFolderFromResponse,
  projectFolderOptions,
  projectFolderPath,
  projectFolderSubtreeIds,
  projectFoldersFromResponse,
  validateProjectFolderName,
} from "./project-folder-tree";

function folder(id: string, overrides: Partial<ProjectFolder> = {}): ProjectFolder {
  return {
    id,
    name: id,
    parentId: null,
    sortOrder: 0,
    createdAt: "2026-10-20T00:00:00.000Z",
    updatedAt: "2026-10-20T00:00:00.000Z",
    ...overrides,
  };
}

const FOLDERS = [
  folder("root-b", { name: "Beta" }),
  folder("root-a", { name: "Alpha", sortOrder: 1 }),
  folder("child-a1", { name: "Alpha child", parentId: "root-a" }),
  folder("grand-a1", { name: "Grand", parentId: "child-a1" }),
];

test("the flat list is normalized from arrays or objects and drops malformed rows", () => {
  assert.deepEqual(
    projectFoldersFromResponse([
      folder("a"),
      folder("a"),
      { id: "broken", name: null, parentId: null },
      null,
      { id: 4 },
    ]).map((item) => item.id),
    ["a"],
  );
  assert.deepEqual(
    projectFoldersFromResponse({ folders: [folder("b")] }).map((item) => item.id),
    ["b"],
  );
  assert.deepEqual(projectFoldersFromResponse(undefined), []);
  assert.equal(projectFolderFromResponse(folder("c"))?.id, "c");
  assert.equal(projectFolderFromResponse({ folder: folder("d") })?.id, "d");
  assert.equal(projectFolderFromResponse({}), null);
});

test("tree building nests children and sorts roots and siblings by sortOrder then name", () => {
  const tree = buildProjectFolderTree(FOLDERS);
  assert.deepEqual(
    tree.map((node) => [node.folder.id, node.depth]),
    [
      ["root-b", 0],
      ["root-a", 0],
    ],
  );
  const alpha = tree[1];
  assert.deepEqual(
    alpha.children.map((node) => [node.folder.id, node.depth]),
    [["child-a1", 1]],
  );
  assert.deepEqual(
    alpha.children[0].children.map((node) => [node.folder.id, node.depth]),
    [["grand-a1", 2]],
  );
  assert.equal(
    compareProjectFolders(folder("x", { name: "b" }), folder("y", { name: "a" })) > 0,
    true,
  );
});

test("unknown parents, self references and cycles never hide folders from the tree", () => {
  const tree = buildProjectFolderTree([
    folder("orphan", { parentId: "missing" }),
    folder("self", { parentId: "self" }),
    folder("cycle-a", { parentId: "cycle-b" }),
    folder("cycle-b", { parentId: "cycle-a" }),
  ]);
  const ids = new Set<string>();
  const visit = (nodes: ReturnType<typeof buildProjectFolderTree>) => {
    for (const node of nodes) {
      ids.add(node.folder.id);
      visit(node.children);
    }
  };
  visit(tree);
  assert.deepEqual([...ids].sort(), ["cycle-a", "cycle-b", "orphan", "self"]);
  assert.equal(
    compareProjectFolders(folder("x", { name: "b" }), folder("y", { name: "a" })) > 0,
    true,
  );
});

test("paths, lookups and subtree ids are cycle-safe", () => {
  assert.deepEqual(
    projectFolderPath(FOLDERS, "grand-a1").map((item) => item.id),
    ["root-a", "child-a1", "grand-a1"],
  );
  assert.deepEqual(projectFolderPath(FOLDERS, "missing"), []);
  assert.deepEqual(
    projectFolderPath([folder("a", { parentId: "b" }), folder("b", { parentId: "a" })], "a").map(
      (item) => item.id,
    ),
    ["b", "a"],
  );
  assert.equal(projectFolderById(FOLDERS, "root-a")?.name, "Alpha");
  assert.equal(projectFolderById(FOLDERS, null), null);
  assert.deepEqual(projectFolderSubtreeIds(FOLDERS, "child-a1"), ["child-a1", "grand-a1"]);
  assert.equal(isProjectFolderInSubtree(FOLDERS, "root-a", "grand-a1"), true);
  assert.equal(isProjectFolderInSubtree(FOLDERS, "root-a", null), false);
});

test("picker options are depth-first and can exclude a folder with its whole subtree", () => {
  assert.deepEqual(
    projectFolderOptions(FOLDERS).map((option) => [option.folder.id, option.depth]),
    [
      ["root-b", 0],
      ["root-a", 0],
      ["child-a1", 1],
      ["grand-a1", 2],
    ],
  );
  assert.deepEqual(
    projectFolderOptions(FOLDERS, "child-a1").map((option) => option.folder.id),
    ["root-b", "root-a"],
  );
  assert.deepEqual(
    projectFolderOptions(FOLDERS, "root-b").map((option) => option.folder.id),
    ["root-a", "child-a1", "grand-a1"],
  );
});

test("folder names mirror the shared schema and renames reject unchanged names", () => {
  assert.deepEqual(validateProjectFolderName("  Client work  "), {
    ok: true,
    name: "Client work",
  });
  assert.deepEqual(validateProjectFolderName("   "), { ok: false, reason: "empty" });
  assert.deepEqual(validateProjectFolderName("x".repeat(101)), {
    ok: false,
    reason: "too-long",
  });
  assert.deepEqual(validateProjectFolderName("Same ", { currentName: "Same" }), {
    ok: false,
    reason: "unchanged",
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

test("the create dialog validates, tracks pending, and reports the new folder", async () => {
  const created: Array<{ name: string; parentId: string | null }> = [];
  const outcomes: unknown[] = [];
  let notified = 0;
  const pendingCreate = deferred<string>();
  const controller = createProjectFolderDialogController({
    create: (payload) => {
      created.push(payload);
      return pendingCreate.promise;
    },
    rename: async () => undefined,
    remove: async () => undefined,
    onSubmitted: (outcome) => outcomes.push(outcome),
    notify: () => {
      notified += 1;
    },
  });
  controller.openCreate(null);
  assert.deepEqual(controller.snapshot(), {
    kind: "create",
    target: null,
    parentId: null,
    name: "",
    pending: false,
    failed: false,
    invalid: null,
  });
  assert.equal(await controller.submit(), false);
  assert.equal(controller.snapshot()?.invalid, "empty");
  controller.changeName("  Client work  ");
  const submitted = controller.submit();
  assert.equal(controller.snapshot()?.pending, true);
  assert.equal(await controller.submit(), false);
  assert.deepEqual(created, [{ name: "Client work", parentId: null }]);
  pendingCreate.resolve("new-folder");
  assert.equal(await submitted, true);
  assert.equal(controller.snapshot(), null);
  assert.deepEqual(outcomes, [{ kind: "create", folderId: "new-folder", parentId: null }]);
  assert.ok(notified > 0);
});

test("a failed folder mutation keeps the dialog and retries the original payload", async () => {
  const calls: Array<{ name: string; parentId: string | null }> = [];
  let fail = true;
  const controller = createProjectFolderDialogController({
    create: async (payload) => {
      calls.push(payload);
      if (fail) throw new Error("offline");
      return "folder-1";
    },
    rename: async () => undefined,
    remove: async () => undefined,
    onSubmitted: () => {},
    notify: () => {},
  });
  controller.openCreate("parent-1");
  controller.changeName("First name");
  assert.equal(await controller.submit(), false);
  assert.equal(controller.snapshot()?.failed, true);
  assert.equal(controller.snapshot()?.pending, false);
  // Editing after the failure must not change what retry sends.
  controller.changeName("Edited name");
  fail = false;
  assert.equal(await controller.retry(), true);
  assert.deepEqual(calls, [
    { name: "First name", parentId: "parent-1" },
    { name: "First name", parentId: "parent-1" },
  ]);
  assert.equal(controller.snapshot(), null);
});

test("rename and delete dialogs carry the target name and can be cancelled", async () => {
  const renames: unknown[] = [];
  const deletes: unknown[] = [];
  const outcomes: unknown[] = [];
  const controller = createProjectFolderDialogController({
    create: async () => "created",
    rename: async (payload) => {
      renames.push(payload);
    },
    remove: async (payload) => {
      deletes.push(payload);
    },
    onSubmitted: (outcome) => outcomes.push(outcome),
    notify: () => {},
  });
  controller.openRename({ id: "folder-1", name: "Same", parentId: "root" });
  controller.changeName("Same");
  assert.equal(await controller.submit(), false);
  assert.equal(controller.snapshot()?.invalid, "unchanged");
  controller.changeName("Renamed");
  assert.equal(await controller.submit(), true);
  assert.deepEqual(renames, [{ id: "folder-1", name: "Renamed" }]);
  assert.deepEqual(outcomes, [{ kind: "rename", folderId: "folder-1", parentId: "root" }]);

  controller.openDelete({ id: "folder-2", name: "Delete me", parentId: null });
  assert.equal(controller.snapshot()?.target?.name, "Delete me");
  controller.cancel();
  assert.equal(controller.snapshot(), null);

  controller.openDelete({ id: "folder-2", name: "Delete me", parentId: null });
  assert.equal(await controller.submit(), true);
  assert.deepEqual(deletes, [{ id: "folder-2" }]);
  assert.deepEqual(outcomes.at(-1), { kind: "delete", folderId: "folder-2", parentId: null });
});
