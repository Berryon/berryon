import assert from "node:assert/strict";
import test from "node:test";
import { renderHook } from "@testing-library/react";
import type { Editor, TLShape, TLShapeId } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { useAgentStore } from "@/stores/use-agent-store";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { handleCanvasKeyDown, useKeyboardShortcuts } from "./use-keyboard-shortcuts";

const dom = installDomTestGlobals();

function setMacPlatform(isMac: boolean) {
  Object.defineProperty(globalThis.navigator, "platform", {
    configurable: true,
    value: isMac ? "MacIntel" : "Win32",
  });
}

function makeShape(
  id: string,
  overrides: Partial<TLShape> = {},
): TLShape & { x: number; y: number } {
  return {
    id: `shape:${id}` as TLShapeId,
    type: "image",
    typeName: "shape",
    parentId: "page:p1",
    index: "a1",
    x: 0,
    y: 0,
    rotation: 0,
    opacity: 1,
    isLocked: false,
    props: { w: 100, h: 100, assetId: null },
    meta: {},
    ...overrides,
  } as unknown as TLShape & { x: number; y: number };
}

function createEditorStub(initialShapes: Array<ReturnType<typeof makeShape>> = []) {
  const shapes = new Map<string, ReturnType<typeof makeShape>>(initialShapes.map((s) => [s.id, s]));
  let selectedIds: TLShapeId[] = [];
  let currentTool = "select";
  let editingShapeId: TLShapeId | null = null;
  let openMenus = false;
  const calls: Array<{ method: string; args: unknown[] }> = [];

  const editor = {
    isDisposed: false,
    getIsReadonly: () => false,
    getCurrentPageId: () => "page:p1",
    getCurrentToolId: () => currentTool,
    setCurrentTool: (tool: string) => {
      currentTool = tool;
      calls.push({ method: "setCurrentTool", args: [tool] });
    },
    setStyleForNextShapes: (style: unknown, value: unknown) => {
      calls.push({ method: "setStyleForNextShapes", args: [style, value] });
    },
    getViewportScreenCenter: () => ({ x: 500, y: 400 }),
    getViewportPageBounds: () => ({ x: 0, y: 0, w: 1000, h: 800, center: { x: 500, y: 400 } }),
    getZoomLevel: () => 1,
    zoomIn: (...args: unknown[]) => calls.push({ method: "zoomIn", args }),
    zoomOut: (...args: unknown[]) => calls.push({ method: "zoomOut", args }),
    resetZoom: (...args: unknown[]) => calls.push({ method: "resetZoom", args }),
    zoomToFit: (...args: unknown[]) => calls.push({ method: "zoomToFit", args }),
    zoomToSelection: (...args: unknown[]) => calls.push({ method: "zoomToSelection", args }),
    getSelectedShapeIds: () => selectedIds,
    getSelectedShapes: () =>
      selectedIds.map((id) => shapes.get(id)).filter((s): s is ReturnType<typeof makeShape> => !!s),
    getOnlySelectedShape: () => (selectedIds.length === 1 ? shapes.get(selectedIds[0]) : null),
    setSelectedShapes: (ids: TLShapeId[]) => {
      selectedIds = ids;
    },
    select: (...ids: TLShapeId[]) => {
      selectedIds = ids;
      calls.push({ method: "select", args: ids });
    },
    selectAll: () => calls.push({ method: "selectAll", args: [] }),
    selectNone: () => {
      selectedIds = [];
      calls.push({ method: "selectNone", args: [] });
    },
    deleteShapes: (items: unknown[]) => calls.push({ method: "deleteShapes", args: [items] }),
    duplicateShapes: (ids: TLShapeId[], offset?: unknown) =>
      calls.push({ method: "duplicateShapes", args: [ids, offset] }),
    flipShapes: (ids: TLShapeId[], direction: "horizontal" | "vertical") =>
      calls.push({ method: "flipShapes", args: [ids, direction] }),
    createAssets: () => editor,
    createShape: (partial: Record<string, unknown>) => {
      const id = (partial.id as TLShapeId) ?? (`shape:created-${shapes.size}` as TLShapeId);
      const created = makeShape(id.replace("shape:", ""), {
        ...partial,
        id,
      } as Partial<TLShape>);
      shapes.set(id, created);
      calls.push({ method: "createShape", args: [partial] });
      return editor;
    },
    updateShape: (partial: Record<string, unknown>) => {
      const existing = shapes.get(String(partial.id));
      if (existing) {
        shapes.set(String(partial.id), { ...existing, ...partial } as ReturnType<typeof makeShape>);
      }
      calls.push({ method: "updateShape", args: [partial] });
      return editor;
    },
    updateShapes: (partials: Array<Record<string, unknown>>) => {
      for (const partial of partials) {
        const existing = shapes.get(String(partial.id));
        if (existing) {
          shapes.set(String(partial.id), { ...existing, ...partial } as ReturnType<
            typeof makeShape
          >);
        }
      }
      calls.push({ method: "updateShapes", args: [partials] });
      return editor;
    },
    getShape: (id: TLShapeId) => shapes.get(id),
    getShapeAncestors: () => [],
    isShapeOrAncestorLocked: (shape: TLShape) => Boolean(shape.isLocked),
    getShapePageBounds: (id: TLShapeId) => {
      const shape = shapes.get(id);
      if (!shape) return null;
      return { x: shape.x, y: shape.y, w: 100, h: 100 };
    },
    getPointInParentSpace: (_shape: TLShape, pt: { x: number; y: number }) => pt,
    getCurrentPageShapes: () => [...shapes.values()],
    getSortedChildIdsForParent: () => [...shapes.keys()],
    bringToFront: (ids: TLShapeId[]) => calls.push({ method: "bringToFront", args: [ids] }),
    sendToBack: (ids: TLShapeId[]) => calls.push({ method: "sendToBack", args: [ids] }),
    bringForward: (ids: TLShapeId[]) => calls.push({ method: "bringForward", args: [ids] }),
    sendBackward: (ids: TLShapeId[]) => calls.push({ method: "sendBackward", args: [ids] }),
    markHistoryStoppingPoint: () => "stop",
    run: (fn: () => void) => fn(),
    getEditingShapeId: () => editingShapeId,
    setEditingShapeId: (id: TLShapeId | null) => {
      editingShapeId = id;
    },
    menus: {
      hasAnyOpenMenus: () => openMenus,
      setHasOpenMenus: (open: boolean) => {
        openMenus = open;
      },
    },
    getContainer: () => ({ focus: () => calls.push({ method: "focusContainer", args: [] }) }),
    setFocusedGroup: () => {},
  };

  return {
    editor: editor as unknown as Editor & {
      setEditingShapeId: (id: TLShapeId | null) => void;
      menus: { setHasOpenMenus: (open: boolean) => void };
    },
    shapes,
    calls,
    setSelectedIds: (ids: TLShapeId[]) => {
      selectedIds = ids;
    },
  };
}

function makeKeyboardEvent(init: {
  key: string;
  code?: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  repeat?: boolean;
  defaultPrevented?: boolean;
  target?: EventTarget | null;
}) {
  let prevented = Boolean(init.defaultPrevented);
  return {
    key: init.key,
    code: init.code ?? "",
    metaKey: Boolean(init.metaKey),
    ctrlKey: Boolean(init.ctrlKey),
    shiftKey: Boolean(init.shiftKey),
    altKey: Boolean(init.altKey),
    isComposing: Boolean(init.isComposing),
    keyCode: init.keyCode ?? 0,
    repeat: Boolean(init.repeat),
    target: init.target ?? document.body,
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
  } as unknown as KeyboardEvent;
}

test("guards block non-global shortcuts when input, IME, shape editing, menu, or dialog is active", () => {
  setMacPlatform(true);
  const { editor, calls, setSelectedIds } = createEditorStub([makeShape("s1")]);
  setSelectedIds(["shape:s1" as TLShapeId]);

  const input = document.createElement("input");
  document.body.appendChild(input);
  input.focus();
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "v" }));
  assert.equal(calls.length, 0);

  // Global Cmd+/ works even when input is focused
  useAgentStore.setState({ isOpen: false });
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "/", code: "Slash", metaKey: true }));
  assert.equal(useAgentStore.getState().isOpen, true);
  document.body.innerHTML = "";
  (document.body as HTMLElement).focus?.();

  // IME composing
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "r", isComposing: true }));
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "a", keyCode: 229 }));
  assert.equal(calls.length, 0);

  // Editing shape
  editor.setEditingShapeId("shape:s1" as TLShapeId);
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "Backspace" }));
  assert.equal(calls.length, 0);
  editor.setEditingShapeId(null);

  // Open menus
  editor.menus.setHasOpenMenus(true);
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "h" }));
  assert.equal(calls.length, 0);
  editor.menus.setHasOpenMenus(false);

  for (const role of ["dialog", "alertdialog", "menu", "listbox"]) {
    const container = document.createElement("div");
    container.setAttribute("role", role);
    const btn = document.createElement("button");
    container.appendChild(btn);
    document.body.appendChild(container);
    for (const key of ["Delete", "Backspace", "v"]) {
      handleCanvasKeyDown(editor, makeKeyboardEvent({ key, target: btn }));
      assert.equal(calls.length, 0, `${role} must own ${key}`);
    }
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "a", target: btn }));
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "L", shiftKey: true, target: btn }));
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "/", metaKey: true, target: btn }));
    assert.equal(useAgentStore.getState().isOpen, true);
    assert.equal(calls.length, 0);
    container.dataset.state = "open";
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "Delete" }));
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "Backspace" }));
    assert.equal(calls.length, 0, "an open overlay still owns deletion during a focus gap");
    container.remove();
  }
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "Delete" }));
  assert.equal(calls.at(-1)?.method, "deleteShapes");
});

test("C switches from hand or draw to select before turning on comment marking", () => {
  useCanvasRailStore.setState({ commentToolActive: false });
  const shape = makeShape("a");
  const { editor, setSelectedIds } = createEditorStub([shape]);
  for (const key of ["h", "p"]) {
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key }));
    setSelectedIds([shape.id]);
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "c" }));
    assert.equal(editor.getCurrentToolId(), "select");
    assert.deepEqual(editor.getSelectedShapeIds(), []);
    assert.equal(useCanvasRailStore.getState().commentToolActive, true);
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "c", repeat: true }));
    assert.equal(useCanvasRailStore.getState().commentToolActive, true);
    handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "c" }));
    assert.equal(useCanvasRailStore.getState().commentToolActive, false);
  }
});

test("holding A or S creates only the initial draft card", () => {
  for (const [key, mediaType] of [
    ["a", "image"],
    ["s", "video"],
  ]) {
    const { editor, calls } = createEditorStub();
    for (const repeat of [false, true, true]) {
      handleCanvasKeyDown(editor, makeKeyboardEvent({ key, repeat }));
    }
    assert.equal(calls.filter((call) => call.method === "createShape").length, 1);
    assert.equal(editor.getOnlySelectedShape()?.meta.mediaType, mediaType);
  }
});

test("tool shortcuts switch tools, create draft cards, toggle comment and shortcuts modal", () => {
  setMacPlatform(true);
  useCanvasRailStore.setState({ commentToolActive: false, shortcutsModalOpen: false });
  const { editor, calls, setSelectedIds } = createEditorStub([
    makeShape("a", { x: 0, y: 0 }),
    makeShape("b", { x: 20, y: 10 }),
  ]);

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "h" }));
  assert.equal(calls.at(-1)?.method, "setCurrentTool");
  assert.equal(calls.at(-1)?.args[0], "hand");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "v" }));
  assert.equal(calls.at(-1)?.args[0], "select");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "f" }));
  assert.equal(calls.at(-1)?.args[0], "frame");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "r" }));
  assert.equal(calls.at(-2)?.method, "setStyleForNextShapes");
  assert.equal(calls.at(-2)?.args[1], "rectangle");
  assert.equal(calls.at(-1)?.args[0], "geo");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "o" }));
  assert.equal(calls.at(-2)?.args[1], "ellipse");
  assert.equal(calls.at(-1)?.args[0], "geo");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "l" }));
  assert.equal(calls.at(-1)?.args[0], "line");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "L", shiftKey: true }));
  assert.equal(calls.at(-1)?.args[0], "arrow");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "t" }));
  assert.equal(
    calls.some((c) => c.method === "setCurrentTool" && c.args[0] === "text"),
    true,
  );

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "p" }));
  assert.equal(calls.at(-1)?.args[0], "draw");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "a" }));
  assert.equal(
    calls.some((c) => c.method === "createShape"),
    true,
  );

  const countBeforeVideo = calls.filter((c) => c.method === "createShape").length;
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "s" }));
  assert.equal(calls.filter((c) => c.method === "createShape").length, countBeforeVideo + 1);

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "c" }));
  assert.equal(useCanvasRailStore.getState().commentToolActive, true);
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "c" }));
  assert.equal(useCanvasRailStore.getState().commentToolActive, false);

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "?", shiftKey: true }));
  assert.equal(useCanvasRailStore.getState().shortcutsModalOpen, true);
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "?", shiftKey: true }));
  assert.equal(useCanvasRailStore.getState().shortcutsModalOpen, false);

  // Shift+A auto layout when 2+ shapes selected
  setSelectedIds(["shape:a" as TLShapeId, "shape:b" as TLShapeId]);
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "A", shiftKey: true }));
  assert.equal(
    calls.some((c) => c.method === "updateShapes"),
    true,
  );
});

test("view, zoom, edit, and layer shortcuts including flipX/flipY work cleanly", () => {
  setMacPlatform(true);
  const { editor, shapes, calls, setSelectedIds } = createEditorStub([
    makeShape("img1", { type: "image", meta: {} }),
    makeShape("img2", { type: "image", meta: {} }),
  ]);
  setSelectedIds(["shape:img1" as TLShapeId]);

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "=", metaKey: true }));
  assert.equal(calls.at(-1)?.method, "zoomIn");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "-", metaKey: true }));
  assert.equal(calls.at(-1)?.method, "zoomOut");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "0", metaKey: true }));
  assert.equal(calls.at(-1)?.method, "resetZoom");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "1", metaKey: true }));
  assert.equal(calls.at(-1)?.method, "zoomToFit");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "!", code: "Digit1", shiftKey: true }));
  assert.equal(calls.at(-1)?.method, "zoomToFit");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "@", code: "Digit2", shiftKey: true }));
  assert.equal(calls.at(-1)?.method, "zoomToSelection");

  // Layer ordering
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "]" }));
  assert.equal(calls.at(-1)?.method, "bringToFront");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "[" }));
  assert.equal(calls.at(-1)?.method, "sendToBack");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "]", metaKey: true }));
  assert.equal(calls.at(-1)?.method, "bringForward");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "[", metaKey: true }));
  assert.equal(calls.at(-1)?.method, "sendBackward");

  // Visibility toggle (Cmd+Shift+H)
  handleCanvasKeyDown(
    editor,
    makeKeyboardEvent({ key: "h", code: "KeyH", metaKey: true, shiftKey: true }),
  );
  assert.equal(shapes.get("shape:img1")?.opacity, 0);

  // Lock toggle (Cmd+Shift+L)
  handleCanvasKeyDown(
    editor,
    makeKeyboardEvent({ key: "l", code: "KeyL", metaKey: true, shiftKey: true }),
  );
  assert.equal(shapes.get("shape:img1")?.isLocked, true);
  // Unlock back so flip works
  handleCanvasKeyDown(
    editor,
    makeKeyboardEvent({ key: "l", code: "KeyL", metaKey: true, shiftKey: true }),
  );
  assert.equal(shapes.get("shape:img1")?.isLocked, false);

  // Flip horizontal (Shift+H) & vertical (Shift+V)
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "H", code: "KeyH", shiftKey: true }));
  assert.equal(shapes.get("shape:img1")?.meta.flipX, true);
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "V", code: "KeyV", shiftKey: true }));
  assert.equal(shapes.get("shape:img1")?.meta.flipY, true);

  // Duplicate (Cmd+D) & Select all (Cmd+A) & Delete
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "d", metaKey: true }));
  assert.equal(calls.at(-1)?.method, "duplicateShapes");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "a", metaKey: true }));
  assert.equal(calls.at(-1)?.method, "selectAll");

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "Delete" }));
  assert.equal(calls.at(-1)?.method, "deleteShapes");

  // Escape
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "Escape" }));
  assert.equal(calls.at(-1)?.method, "selectNone");
});

test("align and distribute shortcuts use e.code with Alt/Option", () => {
  setMacPlatform(true);
  const { editor, shapes, setSelectedIds } = createEditorStub([
    makeShape("s1", { x: 0, y: 0 }),
    makeShape("s2", { x: 100, y: 50 }),
    makeShape("s3", { x: 300, y: 200 }),
  ]);
  setSelectedIds(["shape:s1" as TLShapeId, "shape:s2" as TLShapeId, "shape:s3" as TLShapeId]);

  // Simulate macOS Option dead-key output (e.g. Option+A produces "å", Option+W produces "∑")
  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "å", code: "KeyA", altKey: true }));
  assert.equal(shapes.get("shape:s2")?.x, 0);
  assert.equal(shapes.get("shape:s3")?.x, 0);

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "∑", code: "KeyW", altKey: true }));
  assert.equal(shapes.get("shape:s2")?.y, 0);
  assert.equal(shapes.get("shape:s3")?.y, 0);

  // Spread shapes back out to test distribute horizontal (Alt+Shift+H)
  shapes.get("shape:s1")!.x = 0;
  shapes.get("shape:s2")!.x = 40;
  shapes.get("shape:s3")!.x = 200;
  handleCanvasKeyDown(
    editor,
    makeKeyboardEvent({ key: "Ó", code: "KeyH", altKey: true, shiftKey: true }),
  );
  assert.equal(shapes.get("shape:s2")?.x, 100);
});

test("useKeyboardShortcuts attaches and detaches window keydown listener", () => {
  setMacPlatform(false);
  const { editor, calls } = createEditorStub();
  const { unmount } = renderHook(() => useKeyboardShortcuts(editor));

  window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "h", cancelable: true }));
  assert.equal(
    calls.some((c) => c.method === "setCurrentTool" && c.args[0] === "hand"),
    true,
  );

  const prevLen = calls.length;
  unmount();
  window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "f", cancelable: true }));
  assert.equal(calls.length, prevLen);
});

test("open overlay surfaces block canvas shortcuts and Shift+H/V also flips non-image shapes", () => {
  const { editor, shapes, calls, setSelectedIds } = createEditorStub([
    makeShape("img", { type: "image", meta: {} }),
    makeShape("rect", { type: "geo", meta: {} }),
  ]);
  setSelectedIds(["shape:img" as TLShapeId, "shape:rect" as TLShapeId]);

  handleCanvasKeyDown(editor, makeKeyboardEvent({ key: "H", code: "KeyH", shiftKey: true }));
  assert.equal(shapes.get("shape:img")?.meta.flipX, true);
  assert.deepEqual(calls.at(-1), {
    method: "flipShapes",
    args: [["shape:rect"], "horizontal"],
  });

  const guard = document.createElement("span");
  guard.setAttribute("data-canvas-shortcuts", "off");
  document.body.appendChild(guard);
  try {
    const before = calls.length;
    for (const ev of [
      { key: "Escape" },
      { key: "Delete" },
      { key: "a" },
      { key: "H", code: "KeyH", shiftKey: true },
    ]) {
      handleCanvasKeyDown(editor, makeKeyboardEvent(ev));
    }
    assert.equal(calls.length, before);
  } finally {
    guard.remove();
  }
});

test("dom globals cleanup", () => {
  dom.restore();
  assert.ok(true);
});
