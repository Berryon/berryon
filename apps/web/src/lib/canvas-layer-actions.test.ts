import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLShape, TLShapeId } from "tldraw";
import {
  activateCanvasTextTool,
  canMoveLayers,
  editableSiblings,
  moveLayers,
  preserveGroupRemainders,
  reorderLayers,
  selectContextTarget,
  selectionRoots,
  toggleLayerHidden,
} from "./canvas-layer-actions";

const id = (s: string) => `shape:${s}` as TLShapeId;
function fixture() {
  const records = new Map<string, TLShape>([
    [
      id("g"),
      {
        id: id("g"),
        type: "group",
        parentId: "page:p",
        index: "a2",
        opacity: 1,
        meta: {},
      } as TLShape,
    ],
    [
      id("a"),
      {
        id: id("a"),
        type: "image",
        parentId: id("g"),
        index: "a1",
        opacity: 0.4,
        meta: {},
      } as TLShape,
    ],
    [
      id("b"),
      {
        id: id("b"),
        type: "text",
        parentId: id("g"),
        index: "a2",
        opacity: 1,
        meta: {},
      } as TLShape,
    ],
    [
      id("c"),
      {
        id: id("c"),
        type: "geo",
        parentId: "page:p",
        index: "a3",
        opacity: 1,
        meta: {},
      } as TLShape,
    ],
  ]);
  let selected = [id("a")];
  let hit: TLShape | undefined = records.get(id("c"));
  const calls: unknown[][] = [];
  const ancestors = (s: string | TLShape): TLShape[] => {
    const shape = typeof s === "string" ? records.get(s) : s;
    const parent = shape && records.get(shape.parentId);
    return parent ? [parent, ...ancestors(parent)] : [];
  };
  const update = (patch: Partial<TLShape>) =>
    records.set(patch.id!, { ...records.get(patch.id!), ...patch } as TLShape);
  const editor = {
    getShape: (s: string | TLShape) => (typeof s === "string" ? records.get(s) : s),
    getShapeAncestors: ancestors,
    getCurrentPageId: () => "page:p",
    getIsReadonly: () => false,
    isShapeOrAncestorLocked: (s: TLShape) => !!s.isLocked || ancestors(s).some((a) => a.isLocked),
    hasAncestor: (s: TLShape | undefined, ancestor: string) =>
      !!s && ancestors(s).some((a) => a.id === ancestor),
    getSelectedShapeIds: () => selected,
    getShapeAtPoint: () => hit,
    getOutermostSelectableShape: (s: TLShape) => ancestors(s).at(-1) ?? s,
    select: (...ids: TLShapeId[]) => {
      selected = ids;
    },
    selectNone: () => {
      selected = [];
    },
    setSelectedShapes: (ids: TLShapeId[]) => {
      selected = ids;
    },
    inputs: { currentPagePoint: { x: 0, y: 0 } },
    markHistoryStoppingPoint: () => calls.push(["mark"]),
    run: (fn: () => void) => fn(),
    updateShape: update,
    updateShapes: (patches: Partial<TLShape>[]) => patches.forEach(update),
    getSortedChildIdsForParent: (parent: string) =>
      [...records.values()]
        .filter((s) => s.parentId === parent)
        .sort((a, b) => (a.index < b.index ? -1 : 1))
        .map((s) => s.id),
    reparentShapes: (shapes: TLShape[], parentId: string) =>
      shapes.forEach((s) => {
        update({ ...s, parentId } as TLShape);
      }),
    bringForward: (...args: unknown[]) => calls.push(["forward", ...args]),
  } as unknown as Editor;
  return {
    editor,
    records,
    calls,
    setHit: (s?: TLShape) => {
      hit = s;
    },
  };
}
Object.assign(globalThis, { window: new EventTarget() });

test("context menu selects its target, preserves hit multi-selection, clears blank targets", () => {
  const { editor, records, setHit } = fixture();
  selectContextTarget(editor);
  assert.deepEqual(editor.getSelectedShapeIds(), [id("c")]);
  editor.select(id("a"), id("b"));
  setHit(records.get(id("a")));
  selectContextTarget(editor);
  assert.deepEqual(editor.getSelectedShapeIds(), [id("a"), id("b")]);
  setHit(undefined);
  selectContextTarget(editor);
  assert.deepEqual(editor.getSelectedShapeIds(), []);
});

test("layer moves reject cycles, mixed parents and locked groups; ordering includes non-overlapping siblings", () => {
  const { editor, records, calls } = fixture();
  assert.deepEqual(selectionRoots(editor, [id("g"), id("a")]), [id("g")]);
  assert.equal(editableSiblings(editor, [id("a"), id("c")]), false);
  assert.equal(editableSiblings(editor, [id("a"), id("missing")]), false);
  assert.equal(canMoveLayers(editor, [id("g")], id("a")), false);
  records.get(id("g"))!.isLocked = true;
  assert.equal(canMoveLayers(editor, [id("c")], id("g")), false);
  records.get(id("g"))!.isLocked = false;
  reorderLayers(editor, "forward", [id("a")]);
  assert.deepEqual(calls, [["mark"], ["forward", [id("a")], { considerAllShapes: true }]]);
});

test("batch deletion keeps the surviving child below unrelated layers with inherited opacity", () => {
  const { editor, records } = fixture();
  const group = records.get(id("g"))!;
  group.opacity = 0.5;
  records.set(id("extra"), { ...records.get(id("b"))!, id: id("extra"), index: "a3" } as TLShape);
  const restore = preserveGroupRemainders(editor, [id("b")]);
  records.delete(id("b"));
  records.delete(id("extra"));
  records.delete(id("g"));
  records.set(id("a"), { ...records.get(id("a"))!, parentId: "page:p", index: "a4" } as TLShape);
  restore();
  assert.equal(records.get(id("a"))!.index, "a2");
  assert.equal(records.get(id("a"))!.opacity, 0.2);
});

test("cross-group insertion retains relative order and one undo boundary; visibility restores partial opacity", () => {
  const { editor, records, calls } = fixture();
  assert.equal(moveLayers(editor, [id("b"), id("a")], editor.getCurrentPageId(), id("c")), true);
  const a = records.get(id("a"))!;
  const b = records.get(id("b"))!;
  assert.equal(a.parentId, "page:p");
  assert.ok(a.index < b.index && b.index < records.get(id("c"))!.index);
  assert.equal(calls.filter((c) => c[0] === "mark").length, 1);
  toggleLayerHidden(editor, id("a"));
  assert.equal(records.get(id("a"))!.opacity, 0);
  toggleLayerHidden(editor, id("a"));
  assert.equal(records.get(id("a"))!.opacity, 0.4);
});

test("activating text from a menu focuses the canvas for keyboard cancellation", () => {
  const calls: string[] = [];
  const editor = {
    getOnlySelectedShape: () => undefined,
    setCurrentTool: (tool: string) => calls.push(tool),
    getContainer: () => ({ focus: () => calls.push("focus") }),
  } as unknown as Editor;
  activateCanvasTextTool(editor);
  assert.deepEqual(calls, ["text", "focus"]);
});
