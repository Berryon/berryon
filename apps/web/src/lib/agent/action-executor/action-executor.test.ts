import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { Box, type Editor } from "tldraw";
import { getGenerationTaskPlaceholderIndexes } from "./generation-task-placeholder-indexes";
import { executeUpdateScript } from "./script-actions";
import { executeArrangeShapes, executeMoveShape } from "./shape-actions";

const actionExecutorDir = resolve(import.meta.dirname);

test("generation task submission action requests a canvas save after creating a placeholder", () => {
  const source = readFileSync(resolve(actionExecutorDir, "image-actions.ts"), "utf8");

  assert.match(source, /import \{ requestCanvasSave \} from "@\/lib\/canvas-events"/);
  assert.match(source, /createPlaceholderShape\(editor,[\s\S]*requestCanvasSave\(\)/);
  assert.match(source, /refreshTasks\(\[action\.taskId\], \{ includePayload: true \}\)/);
});

test("agent placeholder groups use the shared non-overlapping canvas placement", () => {
  const source = readFileSync(resolve(actionExecutorDir, "image-actions.ts"), "utf8");

  assert.match(
    source,
    /const layoutWidth = width \* outputCount \+ PLACEHOLDER_GAP \* \(outputCount - 1\)/,
  );
  assert.match(source, /findNonOverlappingPosition\(editor, \[\], layoutWidth, height/);
  assert.match(source, /getPlaceholderLayout\([\s\S]*?outputIndexes\.length,\n\s*\)/);
  assert.doesNotMatch(source, /lastPlaceholderTimestamp|pendingPlaceholderCount/);
});

test("generation task submission creates one binding per provider output", () => {
  assert.deepEqual(
    getGenerationTaskPlaceholderIndexes({
      _type: "generation_task_submitted",
      taskId: "task-midjourney",
      projectId: "project-1",
      mediaType: "image",
      prompt: "editorial portrait",
      aspectRatio: "4:5",
      outputCount: 4,
    }),
    [0, 1, 2, 3],
  );
});

test("canvas mutation action modules wait for persisted shape changes", () => {
  const shapeActions = readFileSync(resolve(actionExecutorDir, "shape-actions.ts"), "utf8");
  const scriptActions = readFileSync(resolve(actionExecutorDir, "script-actions.ts"), "utf8");
  const canvas = readFileSync(
    resolve(actionExecutorDir, "../../../components/canvas/tldraw-canvas.tsx"),
    "utf8",
  );

  assert.match(shapeActions, /executeMoveShape[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.doesNotMatch(shapeActions, /executeDeleteShape/);
  assert.match(shapeActions, /executeArrangeShapes[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.match(scriptActions, /executeCreateScript[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.match(scriptActions, /executeUpdateScript[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.match(
    canvas,
    /onCanvasSaveRequest\(\(requestId, dirtyOnly\)[\s\S]*?performSave\(false, requestId, dirtyOnly\)/,
  );
  assert.match(
    canvas,
    /if \(meta\?\.source\) return;[\s\S]*const maxEdge = Math\.max\(w, h\)/,
    "loading persisted media must not silently normalize its dimensions",
  );
});

test("arrange shapes resolves model-emitted ids and waits for the matching save", async () => {
  const updates: Array<{
    id: string;
    x: number;
    y: number;
    props?: { w: number; h: number };
  }> = [];
  const shapes = new Map([
    [
      "shape:image-a",
      { id: "shape:image-a", type: "image", x: 0, y: 0, props: { w: 320, h: 320 } },
    ],
    [
      "shape:image-b",
      { id: "shape:image-b", type: "image", x: 400, y: 0, props: { w: 320, h: 320 } },
    ],
  ]);

  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });

  const editor = {
    getShape: (id: string) => shapes.get(id),
    getCurrentPageShapes: () => Array.from(shapes.values()),
    updateShape: (shape: {
      id: string;
      x: number;
      y: number;
      props?: { w: number; h: number };
    }) => {
      updates.push({ id: shape.id, x: shape.x, y: shape.y, props: shape.props });
    },
  } as unknown as Editor;

  try {
    const didArrange = await executeArrangeShapes(
      {
        layout: "row",
        positions: [
          { shapeId: "image-a", x: 100, y: 120, w: 480, h: 480 },
          { shapeId: "shape:image-b", x: 440, y: 120 },
        ],
      },
      editor,
    );

    assert.equal(didArrange, true);
    assert.deepEqual(updates, [
      { id: "shape:image-a", x: 100, y: 120, props: { w: 480, h: 480 } },
      { id: "shape:image-b", x: 440, y: 120, props: undefined },
    ]);
  } finally {
    globalThis.window = previousWindow;
  }
});

test("moving a shape outside the viewport keeps the previous view and result visible", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });
  const shape = {
    id: "shape:note",
    type: "script",
    x: 300,
    y: 760,
    props: { w: 1220, h: 191 },
  };
  let framedBounds: { x: number; y: number; w: number; h: number } | undefined;
  let framedInset: number | undefined;
  const viewport = new Box(0, 0, 1600, 1000);
  const editor = {
    getShape: () => shape,
    getViewportPageBounds: () => viewport,
    updateShape: (update: { x: number; y: number }) => {
      shape.x = update.x;
      shape.y = update.y;
    },
    getShapePageBounds: () => ({
      x: shape.x,
      y: shape.y,
      w: shape.props.w,
      h: shape.props.h,
    }),
    zoomToBounds: (
      bounds: { x: number; y: number; w: number; h: number },
      options: { inset?: number },
    ) => {
      framedBounds = bounds;
      framedInset = options.inset;
    },
  } as unknown as Editor;

  try {
    assert.equal(await executeMoveShape({ shapeId: shape.id, x: 300, y: -100 }, editor), true);
    assert.ok(framedBounds);
    assert.equal(framedBounds.y, -100);
    assert.equal(framedBounds.y + framedBounds.h, 1000);
    assert.equal(framedInset, 96);
  } finally {
    globalThis.window = previousWindow;
  }
});

test("arrange shapes fits script cards from rendered DOM content when authorized", async () => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousGetComputedStyle = globalThis.getComputedStyle;
  const previousRequestAnimationFrame = globalThis.requestAnimationFrame;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });
  const editorElement = { scrollHeight: 126 };
  const contentElement = { querySelector: () => editorElement };
  const headerElement = { clientHeight: 33 };
  const rootElement = {
    querySelector: (selector: string) =>
      selector === "[data-script-header]" ? headerElement : contentElement,
  };
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { getElementById: () => rootElement },
  });
  Object.defineProperty(globalThis, "getComputedStyle", {
    configurable: true,
    value: (element: unknown) =>
      element === contentElement
        ? { paddingTop: "16px", paddingBottom: "16px" }
        : { borderTopWidth: "1px", borderBottomWidth: "1px" },
  });
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    configurable: true,
    value: (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    },
  });
  const shape = {
    id: "shape:note",
    type: "script",
    x: 0,
    y: 0,
    meta: {},
    props: { w: 420, h: 1278 },
  };
  let fittedHeight: number | undefined;
  const editor = {
    getShape: () => shape,
    getCurrentPageShapes: () => [shape],
    updateShape: (update: { props?: { h?: number } }) => {
      fittedHeight = update.props?.h;
    },
  } as unknown as Editor;

  try {
    assert.equal(
      await executeArrangeShapes(
        {
          layout: "free",
          fitContent: true,
          positions: [{ shapeId: "shape:note", x: 640, y: 720, w: 1240, h: 600 }],
        },
        editor,
      ),
      true,
    );
    assert.equal(fittedHeight, 193);
  } finally {
    globalThis.window = previousWindow;
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: previousDocument,
    });
    Object.defineProperty(globalThis, "getComputedStyle", {
      configurable: true,
      value: previousGetComputedStyle,
    });
    Object.defineProperty(globalThis, "requestAnimationFrame", {
      configurable: true,
      value: previousRequestAnimationFrame,
    });
  }
});

test("arrange shapes makes no changes when any target id is missing", async () => {
  const updateShape = (_shape: unknown) => {
    throw new Error("arrange must validate every target before updating");
  };
  const editor = {
    getShape: (id: string) =>
      id === "shape:image-a" ? { id, type: "image", x: 0, y: 0 } : undefined,
    updateShape,
  } as unknown as Editor;

  const didArrange = await executeArrangeShapes(
    {
      layout: "row",
      positions: [
        { shapeId: "shape:image-a", x: 100, y: 120 },
        { shapeId: "shape:Image-b", x: 440, y: 120 },
      ],
    },
    editor,
  );

  assert.equal(didArrange, false);
});

test("arrange treats older revisions normally and leaves unrelated shapes unchanged", async () => {
  const shapes = new Map<
    string,
    { id: string; type: string; x: number; y: number; meta: Record<string, unknown> }
  >([
    [
      "shape:old",
      {
        id: "shape:old",
        type: "image",
        x: 0,
        y: 0,
        meta: { supersededByShapeId: "shape:final" },
      },
    ],
    ["shape:final", { id: "shape:final", type: "image", x: 400, y: 0, meta: {} }],
  ]);
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });
  const editor = {
    getShape: (id: string) => shapes.get(id),
    getCurrentPageShapes: () => Array.from(shapes.values()),
    updateShape: (update: { id: string }) => {
      const current = shapes.get(update.id);
      if (current) shapes.set(update.id, { ...current, ...update });
    },
  } as unknown as Editor;

  try {
    assert.equal(
      await executeArrangeShapes(
        {
          layout: "row",
          positions: [
            { shapeId: "shape:old", x: 0, y: 0 },
            { shapeId: "shape:final", x: 340, y: 0 },
          ],
        },
        editor,
      ),
      true,
    );
    assert.deepEqual(shapes.get("shape:old")?.meta, { supersededByShapeId: "shape:final" });
    const original = structuredClone(shapes.get("shape:old"));

    assert.equal(
      await executeArrangeShapes(
        {
          layout: "row",
          positions: [{ shapeId: "shape:final", x: 0, y: 0 }],
        },
        editor,
      ),
      true,
    );
    assert.deepEqual(shapes.get("shape:old"), original);
  } finally {
    globalThis.window = previousWindow;
  }
});

test("update script reports failure when the target shape does not exist", async () => {
  const editor = { getShape: () => undefined } as unknown as Editor;

  const didUpdate = await executeUpdateScript(
    { shapeId: "shape:missing", content: "New content" },
    editor,
  );

  assert.equal(didUpdate, false);
});

test("update script resolves model-emitted shape ids without the tldraw prefix", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });
  let updatedId = "";
  const editor = {
    getShape: (id: string) =>
      id === "shape:checklist"
        ? { id, type: "script", props: { content: "Summer launch" } }
        : undefined,
    updateShape: (shape: { id: string }) => {
      updatedId = shape.id;
    },
  } as unknown as Editor;

  try {
    assert.equal(
      await executeUpdateScript({ shapeId: "checklist", content: "Autumn launch" }, editor),
      true,
    );
    assert.equal(updatedId, "shape:checklist");
  } finally {
    globalThis.window = previousWindow;
  }
});

test("update script append mode preserves existing content", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });
  let updatedContent = "";
  const editor = {
    getShape: () => ({
      id: "shape:checklist",
      type: "script",
      props: { content: "Original checklist" },
    }),
    updateShape: (shape: { props: { content?: string } }) => {
      updatedContent = shape.props.content ?? "";
    },
  } as unknown as Editor;

  try {
    const didUpdate = await executeUpdateScript(
      {
        shapeId: "shape:checklist",
        content: "New response strategy",
        mode: "append",
      },
      editor,
    );

    assert.equal(didUpdate, true);
    assert.equal(updatedContent, "Original checklist\n\nNew response strategy");
  } finally {
    globalThis.window = previousWindow;
  }
});

test("update script persists explicit committed state changes", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });
  let committedIdentity = "";
  let committedConstraints: unknown;
  const editor = {
    getShape: () => ({
      id: "shape:brand",
      type: "script",
      props: { content: "Brand definition", committedIdentity: "Old Name" },
    }),
    updateShape: (shape: {
      props: { committedIdentity?: string; committedConstraints?: unknown };
    }) => {
      committedIdentity = shape.props.committedIdentity ?? "";
      committedConstraints = shape.props.committedConstraints;
    },
  } as unknown as Editor;

  try {
    assert.equal(
      await executeUpdateScript(
        {
          shapeId: "shape:brand",
          content: "Brand definition renamed to New Name",
          committedIdentity: "New Name",
          committedConstraints: { preserve: ["cobalt blue"], avoid: ["pastel pink"] },
        },
        editor,
      ),
      true,
    );
    assert.equal(committedIdentity, "New Name");
    assert.deepEqual(committedConstraints, {
      preserve: ["cobalt blue"],
      avoid: ["pastel pink"],
    });
  } finally {
    globalThis.window = previousWindow;
  }
});
