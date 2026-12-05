import assert from "node:assert/strict";

// Run with an ego-browser Page on a disposable local canvas; see docs/operations/canvas-toolbar-regression.md.
export async function checkCanvasToolbar(page) {
  const url = new URL(await page.url());
  assert.ok(url.hostname.endsWith(".localhost"), "Only run against local development");
  assert.match(url.pathname, /^\/canvas\/[\w-]+$/);
  const fixture = await page.evaluate(async () => {
    const { useAgentStore } = await import("/src/stores/use-agent-store.ts");
    const { requestCanvasSave } = await import("/src/lib/canvas-events.ts");
    const editor = useAgentStore.getState().editorRef;
    if (!editor?.isIn("select.idle")) throw new Error("Open an idle local canvas first");
    if (useAgentStore.getState().isOpen) throw new Error("Close the Agent panel first");
    const viewport = editor.getViewportScreenBounds();
    if (viewport.w < 1100 || viewport.h < 700)
      throw new Error("Use a viewport of at least 1100×700");
    const camera = { ...editor.getCamera() };
    const selectedIds = [...editor.getSelectedShapeIds()];
    const focusedGroup = editor.getFocusedGroup()?.id ?? null;
    editor.setFocusedGroup(null);
    const x =
      Math.max(
        0,
        ...editor.getCurrentPageShapes().map((s) => editor.getShapePageBounds(s)?.maxX ?? 0),
      ) + 2000;
    const assetId = `asset:toolbar-regression-${crypto.randomUUID()}`;
    const ids = [0, 1].map(() => `shape:toolbar-regression-${crypto.randomUUID()}`);
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="180"><rect width="220" height="180" fill="#d9c8a9"/><circle cx="110" cy="90" r="50" fill="#716887"/></svg>';
    editor.createAssets([
      {
        id: assetId,
        type: "image",
        typeName: "asset",
        meta: {},
        props: {
          name: "Toolbar regression",
          src: `data:image/svg+xml,${encodeURIComponent(svg)}`,
          w: 220,
          h: 180,
          mimeType: "image/svg+xml",
          isAnimated: false,
        },
      },
    ]);
    editor.createShapes(
      ids.map((id, index) => ({
        id,
        type: "image",
        parentId: editor.getCurrentPageId(),
        x: x + index * 380,
        y: 2000,
        meta: {},
        props: { assetId, w: 220, h: 180 },
      })),
    );
    requestCanvasSave();
    editor.select(ids[0]);
    editor.zoomToBounds({ x: x - 180, y: 1800, w: 980, h: 650 }, { animation: { duration: 0 } });
    return { ids, assetId, camera, selectedIds, focusedGroup };
  });
  const passed = [];

  async function waitForToolbar(ids, path = "select.idle") {
    await page.waitForFunction(
      async ({ ids, path }) => {
        const { useAgentStore } = await import("/src/stores/use-agent-store.ts");
        const editor = useAgentStore.getState().editorRef;
        const dragging = path !== "select.idle";
        if (!editor.isIn(path) || editor.inputs.isDragging !== dragging) return false;
        if (editor.getSelectedShapeIds().slice().sort().join() !== ids.slice().sort().join())
          return false;
        const bars = [...document.querySelectorAll('[role="toolbar"]')].filter((el) =>
          el.checkVisibility(),
        );
        if (dragging || ids.length === 0) return bars.length === 0;
        if (bars.length !== 1) return false;
        const bar = bars[0];
        const rect = bar.getBoundingClientRect();
        if (rect.left < 0 || rect.top < 0 || rect.right > innerWidth || rect.bottom > innerHeight)
          return false;
        // Presence alone misses offscreen or covered controls.
        const buttons = [...bar.querySelectorAll("button:not(:disabled)")];
        return (
          buttons.length > 0 &&
          buttons.every((button) => {
            const r = button.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.height > 0 &&
              button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            );
          })
        );
      },
      { ids, path },
      { timeout: 3000 },
    );
  }

  async function geometry() {
    return page.evaluate(async (ids) => {
      const { useAgentStore } = await import("/src/stores/use-agent-store.ts");
      const editor = useAgentStore.getState().editorRef;
      return ids.map((id) => {
        const shape = editor.getShape(id);
        const b = editor.getShapePageBounds(id);
        const center = editor.pageToScreen({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
        return {
          x: shape.x,
          y: shape.y,
          w: shape.props.w,
          h: shape.props.h,
          rotation: shape.rotation,
          center,
          topLeft: editor.pageToScreen({ x: b.x, y: b.y }),
          bottomRight: editor.pageToScreen({ x: b.maxX, y: b.maxY }),
        };
      });
    }, fixture.ids);
  }

  async function handlePoint(kind) {
    return page.evaluate((kind) => {
      const element = document.querySelector(`[data-testid="selection.${kind}.bottom-right"]`);
      if (!element?.checkVisibility()) throw new Error(`Missing ${kind} handle`);
      const r = element.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, kind);
  }

  async function gesture(kind, ids, cancel = false) {
    const before = await geometry();
    const start = kind === "drag" ? before[0].center : await handlePoint(kind);
    const delta = kind === "rotate" ? { x: -70, y: 55 } : { x: 45, y: 35 };
    const path = {
      drag: "select.translating",
      resize: "select.resizing",
      rotate: "select.rotating",
    }[kind];
    await page.mouse.move(start.x, start.y, { label: `${kind} selected images` });
    await page.mouse.down();
    try {
      await page.mouse.move(start.x + delta.x, start.y + delta.y, { steps: 8 });
      await waitForToolbar(ids, path);
      if (cancel) await page.keyboard.press("Escape");
    } finally {
      await page.mouse.up();
    }
    await waitForToolbar(ids);
    const after = await geometry();
    for (const id of ids) {
      const index = fixture.ids.indexOf(id);
      const field = { drag: "x", resize: "w", rotate: "rotation" }[kind];
      if (cancel) {
        for (const key of ["x", "y", "w", "h", "rotation"]) {
          assert.ok(
            Math.abs(before[index][key] - after[index][key]) < 0.0001,
            `cancel ${kind}: ${key} must restore`,
          );
        }
      } else {
        assert.ok(
          Math.abs(before[index][field] - after[index][field]) > 0.001,
          `${kind} must change ${field}`,
        );
      }
    }
    const name = `${ids.length === 1 ? "single" : "multi"} ${cancel ? "cancel " : ""}${kind}`;
    passed.push(name);
    console.log(`PASS ${name}`);
  }

  try {
    await waitForToolbar([fixture.ids[0]]);
    for (const kind of ["drag", "resize", "rotate"]) {
      await gesture(kind, [fixture.ids[0]]);
      await gesture(kind, [fixture.ids[0]], true);
    }

    for (const percent of [25, 50, 200, 100]) {
      await page.click('button[title="缩放选项"],button[title="Zoom options"]');
      await page.click(`loc=role:button[name="${percent}%"]`);
      await page.waitForFunction(async (percent) => {
        const { useAgentStore } = await import("/src/stores/use-agent-store.ts");
        return (
          Math.abs(useAgentStore.getState().editorRef.getZoomLevel() - percent / 100) < 0.00001
        );
      }, percent);
      await waitForToolbar([fixture.ids[0]]);
      passed.push(`canvas zoom ${percent}%`);
    }

    for (const direction of ["out", "in"]) {
      const selector =
        direction === "out"
          ? 'button[aria-label="缩小"],button[aria-label="Zoom out"]'
          : 'button[aria-label="放大"],button[aria-label="Zoom in"]';
      const previousZoom = await page.evaluate(async () => {
        const { useAgentStore } = await import("/src/stores/use-agent-store.ts");
        return useAgentStore.getState().editorRef.getZoomLevel();
      });
      await page.click(selector, { label: `Zoom ${direction} canvas` });
      await page.waitForFunction(
        async ({ previousZoom, direction }) => {
          const { useAgentStore } = await import("/src/stores/use-agent-store.ts");
          const editor = useAgentStore.getState().editorRef;
          const zoom = editor.getZoomLevel();
          if (editor.getCameraState() !== "idle") return false;
          return direction === "out" ? zoom < previousZoom : zoom > previousZoom;
        },
        { previousZoom, direction },
      );
      await waitForToolbar([fixture.ids[0]]);
      passed.push(`canvas zoom ${direction}`);
    }

    const second = (await geometry())[1].center;
    await page.keyboard.down("Shift");
    try {
      await page.mouse.click(second.x, second.y, { label: "Add second image to selection" });
    } finally {
      await page.keyboard.up("Shift");
    }
    await waitForToolbar(fixture.ids);
    passed.push("shift multi-select");
    for (const kind of ["drag", "resize", "rotate"]) {
      await gesture(kind, fixture.ids);
      await gesture(kind, fixture.ids, true);
    }

    await page.keyboard.press("Escape");
    await waitForToolbar([]);
    const bounds = await geometry();
    const start = {
      x: Math.min(...bounds.map((b) => b.topLeft.x)) - 30,
      y: Math.min(...bounds.map((b) => b.topLeft.y)) - 30,
    };
    const end = {
      x: Math.max(...bounds.map((b) => b.bottomRight.x)) + 30,
      y: Math.max(...bounds.map((b) => b.bottomRight.y)) + 30,
    };
    await page.mouse.move(start.x, start.y, { label: "Box select both images" });
    await page.mouse.down();
    try {
      await page.mouse.move(end.x, end.y, { steps: 8 });
      await waitForToolbar(fixture.ids, "select.brushing");
    } finally {
      await page.mouse.up();
    }
    await waitForToolbar(fixture.ids);
    passed.push("box multi-select");
    await page.keyboard.press("Escape");
    await waitForToolbar([]);
    for (const [index, id] of fixture.ids.entries()) {
      const center = (await geometry())[index].center;
      await page.mouse.click(center.x, center.y, { label: "Select one image again" });
      await waitForToolbar([id]);
    }
    passed.push("deselect and switch single selection");
    return passed;
  } catch (error) {
    const state = await page.evaluate(async () => {
      const { useAgentStore } = await import("/src/stores/use-agent-store.ts");
      const editor = useAgentStore.getState().editorRef;
      return {
        path: editor.getPath(),
        dragging: editor.inputs.isDragging,
        selected: editor.getSelectedShapeIds(),
        zoom: editor.getZoomLevel(),
        toolbars: document.querySelectorAll('[role="toolbar"]').length,
      };
    });
    throw new Error(
      `Canvas toolbar check failed after [${passed.join(", ")}], ${JSON.stringify(state)}: ${error.message}`,
      { cause: error },
    );
  } finally {
    await page.mouse.up();
    await page.keyboard.up("Shift");
    await page.evaluate(async (fixture) => {
      const { useAgentStore } = await import("/src/stores/use-agent-store.ts");
      const { requestCanvasSaveAndWait } = await import("/src/lib/canvas-events.ts");
      const editor = useAgentStore.getState().editorRef;
      editor.cancel();
      editor.deleteShapes(fixture.ids);
      editor.deleteAssets([fixture.assetId]);
      editor.setFocusedGroup(fixture.focusedGroup);
      editor.setSelectedShapes(fixture.selectedIds);
      editor.setCamera(fixture.camera);
      await requestCanvasSaveAndWait();
      if (fixture.ids.some((id) => editor.getShape(id)) || editor.getAsset(fixture.assetId)) {
        throw new Error("Toolbar fixture cleanup failed");
      }
    }, fixture);
  }
}
