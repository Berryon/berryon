import { describe, expect, it } from "vitest";
import { checkParent, type Folder, FolderTreeError, folderSubtree } from "./folder-tree";

function folder(id: string, parentId: string | null = null): Folder {
  return {
    id,
    parentId,
    name: id,
    userId: "owner",
    teamId: null,
    sortOrder: 0,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}
function tree(...folders: Folder[]) {
  return new Map(folders.map((entry) => [entry.id, entry]));
}

describe("owner folder tree traversal", () => {
  it("keeps root-first parent order, nested siblings and empty folders without other roots", () => {
    const folders = tree(
      folder("root"),
      folder("child", "root"),
      folder("deep", "child"),
      folder("empty", "root"),
      folder("outside"),
    );
    expect(folderSubtree(folders, "root").map(({ id }) => id)).toEqual([
      "root",
      "child",
      "deep",
      "empty",
    ]);
    expect(folderSubtree(folders, "empty").map(({ id }) => id)).toEqual(["empty"]);
    expect(folderSubtree(folders, "missing")).toEqual([]);
  });

  it("rejects a reachable cycle or self-parent instead of looping or duplicating a folder", () => {
    for (const folders of [tree(folder("a", "a")), tree(folder("a", "b"), folder("b", "a"))]) {
      expect(() => folderSubtree(folders, "a")).toThrow(FolderTreeError);
    }
  });

  it("does not truncate large subtrees and uses iterative traversal for deep nesting", () => {
    const folders = tree(
      ...Array.from({ length: 2000 }, (_, index) =>
        folder(String(index), index ? String(index - 1) : null),
      ),
    );
    expect(folderSubtree(folders, "0")).toHaveLength(2000);
    expect(folderSubtree(folders, "0").at(-1)?.id).toBe("1999");
  });

  it("validates parents against missing, corrupt and self/descendant chains", () => {
    const folders = tree(
      folder("root"),
      folder("child", "root"),
      folder("a", "b"),
      folder("b", "a"),
    );
    expect(checkParent(folders, null, "root")).toBeNull();
    expect(checkParent(folders, "root", "child")).toBeNull();
    expect(checkParent(folders, "missing")).toBe("missing");
    expect(checkParent(folders, "child", "root")).toBe("cycle");
    expect(checkParent(folders, "a")).toBe("cycle");
  });
});
