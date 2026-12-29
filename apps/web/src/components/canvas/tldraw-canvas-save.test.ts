import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { createCanvasSaveQueue, saveBeforeCanvasDeparture } from "../../lib/canvas-save-queue";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("canvas saves serialize snapshots and an old completion leaves newer edits dirty", async () => {
  const queue = createCanvasSaveQueue();
  const first = deferred();
  const starts: number[] = [];
  queue.markDirty();
  const one = queue.save(async () => {
    starts.push(1);
    await first.promise;
  });
  await Promise.resolve();
  queue.markDirty();
  assert.equal(queue.needsAutoSave(), true, "an in-flight write cannot include a later edit");
  const two = queue.save(async () => {
    starts.push(2);
  });
  assert.equal(queue.needsAutoSave(), false, "the waiting save will capture this edit");
  const otherProject = createCanvasSaveQueue();
  otherProject.markDirty();
  assert.equal(otherProject.needsAutoSave(), true, "a pending save only covers its own project");
  assert.deepEqual(starts, [1]);
  first.resolve();
  await one;
  assert.equal(queue.isDirty(), true);
  await two;
  assert.equal(queue.isDirty(), false);
  assert.deepEqual(starts, [1, 2]);
});

test("failed saves remain dirty and permit a later successful retry", async () => {
  const queue = createCanvasSaveQueue();
  queue.markDirty();
  await assert.rejects(
    queue.save(async () => {
      throw new Error("offline");
    }),
  );
  assert.equal(queue.isDirty(), true);
  await queue.save(async () => {});
  assert.equal(queue.isDirty(), false);
});

test("a dirty-only flush waits for existing changes without rewriting a clean canvas", async () => {
  const queue = createCanvasSaveQueue();
  const write = deferred();
  let writes = 0;
  queue.markDirty();
  const save = queue.save(async () => {
    writes += 1;
    await write.promise;
  });
  const flush = queue.save(async () => {
    writes += 1;
  }, true);
  write.resolve();
  await Promise.all([save, flush]);
  assert.equal(writes, 1);
  assert.equal(queue.isDirty(), false);
});

test("departure waits for persistence and stays when saving fails or new edits arrive", async () => {
  const queue = createCanvasSaveQueue();
  queue.markDirty();
  const first = deferred();
  const decisions: string[] = [];
  const save = async () => {
    await queue.save(() => first.promise);
    return true;
  };
  const departure = saveBeforeCanvasDeparture(
    save,
    queue.isDirty,
    () => decisions.push("leave"),
    () => decisions.push("stay"),
    () => true,
  );
  await Promise.resolve();
  assert.equal(decisions.length, 0);
  first.resolve();
  await departure;
  assert.deepEqual(decisions, ["leave"]);
  await saveBeforeCanvasDeparture(
    async () => false,
    queue.isDirty,
    () => decisions.push("leave"),
    () => decisions.push("stay"),
    () => true,
  );
  await saveBeforeCanvasDeparture(
    async () => {
      queue.markDirty();
      return true;
    },
    queue.isDirty,
    () => decisions.push("leave"),
    () => decisions.push("stay"),
    () => true,
  );
  assert.deepEqual(decisions, ["leave", "stay", "stay"]);
  assert.equal(
    createCanvasSaveQueue().isDirty(),
    false,
    "another project owns an independent queue",
  );
});

test("cancelled departures skip both navigation callbacks after successful or failed saves", async () => {
  for (const saved of [true, false]) {
    const pending = deferred();
    let current = true;
    const decisions: string[] = [];
    const departure = saveBeforeCanvasDeparture(
      async () => {
        await pending.promise;
        return saved;
      },
      () => false,
      () => decisions.push("leave"),
      () => decisions.push("stay"),
      () => current,
    );
    current = false;
    pending.resolve();
    await departure;
    assert.deepEqual(decisions, []);
  }
});

test("canvas departure rerenders save once, use the latest target, and cancel stale completion", async () => {
  // Run the real component with the existing VM hook-test pattern, including effect cleanup.
  type Slot = { current?: unknown; value?: unknown; deps?: unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  const changed = (slot: Slot | undefined, deps: unknown[]) =>
    !slot?.deps || deps.some((dep, i) => !Object.is(dep, slot.deps?.[i]));
  const noop = () => {};
  const useEffect = (callback: () => undefined | (() => void), deps: unknown[]) => {
    const index = cursor++;
    const previous = slots[index];
    if (!changed(previous, deps)) return;
    slots[index] = { deps };
    effects.push(() => {
      previous?.cleanup?.();
      slots[index].cleanup = callback();
    });
  };
  const hooks = {
    useRef(value: unknown) {
      const index = cursor++;
      slots[index] ??= { current: value };
      return slots[index];
    },
    useState(value: unknown) {
      const index = cursor++;
      slots[index] ??= { value };
      return [
        slots[index].value,
        (next: unknown) => {
          slots[index].value = next;
        },
      ];
    },
    useCallback(callback: unknown, deps: unknown[]) {
      const index = cursor++;
      if (changed(slots[index], deps)) slots[index] = { value: callback, deps };
      return slots[index].value;
    },
    useEffectEvent: (callback: () => void) => callback,
    useEffect,
    useLayoutEffect: useEffect,
  };
  const decisions: string[] = [];
  const blocked = (target: string) => ({
    state: "blocked",
    proceed: () => decisions.push(target),
    reset: () => decisions.push("stay"),
  });
  let blocker: { state: string; proceed?: () => void; reset?: () => void } = { state: "unblocked" };
  let pendingSave = deferred();
  let saves = 0;
  const queue = {
    isDirty: () => false,
    async save() {
      saves++;
      await pendingSave.promise;
    },
  };
  const module = { exports: {} as { TldrawCanvas: (props: object) => void } };
  const dependencies: Record<string, unknown> = {
    react: hooks,
    "@/env": { env: { VITE_SELF_HOST_MODE: false } },
    "react/jsx-runtime": { jsx: noop, jsxs: noop },
    "react-i18next": { useTranslation: () => ({ t: noop }) },
    "react-router": { useBlocker: () => blocker },
    sonner: { toast: { success: noop, error: noop } },
    "@/stores/use-ai-store": {
      useAIStore: (select?: (state: { setProjectId: typeof noop }) => unknown) => {
        const state = { setProjectId: noop };
        return select ? select(state) : state;
      },
    },
    "@/stores/use-generation-task-store": { useGenerationTaskStore: () => noop },
    "@/stores/use-agent-store": {
      AGENT_PANEL_MAXIMIZED_MAX_WIDTH: 960,
      useAgentStore: Object.assign(
        (select: (state: object) => unknown) =>
          select({
            isOpen: true,
            agentPanelWidth: 400,
            agentPanelSide: "left",
            isMaximized: false,
          }),
        { getState: () => ({ openPanel: noop, setEditor: noop }) },
      ),
    },
    "@/stores/use-canvas-rail-store": {
      LEFT_RESOURCE_DRAWER_WIDTH: 320,
      RIGHT_DRAWER_WIDTH: 280,
      useCanvasRailStore: (select: (state: object) => unknown) =>
        select({ leftDrawer: null, rightDrawer: null }),
    },
    "@/providers/theme-provider": { useTheme: () => ({ resolvedTheme: "dark" }) },
    "@/lib/pending-generation-draft-storage": { hasPendingGenerationDraft: () => false },
    "@/lib/canvas-save-queue": { createCanvasSaveQueue: () => queue, saveBeforeCanvasDeparture },
    "@/lib/canvas-events": { onCanvasSaveRequest: () => noop, notifyCanvasSaved: noop },
    "@/hooks/use-prevent-browser-zoom": { usePreventBrowserZoom: noop },
    "./canvas-background-themes": { useCanvasBackgroundTheme: () => ({ theme: {} }) },
  };
  runInNewContext(
    transformSync(readFileSync(new URL("./tldraw-canvas.tsx", import.meta.url), "utf8"), {
      loader: "tsx",
      format: "cjs",
      jsx: "automatic",
    }).code,
    {
      module,
      require: (name: string) => dependencies[name] ?? {},
      window: { addEventListener: noop, removeEventListener: noop, innerWidth: 1440 },
      setTimeout: () => 1,
      clearTimeout: noop,
    },
  );
  function render(nextBlocker: typeof blocker) {
    blocker = nextBlocker;
    cursor = 0;
    module.exports.TldrawCanvas({ projectId: "project", onSave: () => Promise.resolve() });
    for (const effect of effects.splice(0)) effect();
  }
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  render(blocker);
  render(blocked("first target"));
  render(blocked("latest target"));
  assert.equal(saves, 1);
  pendingSave.resolve();
  await flush();
  assert.deepEqual(decisions, ["latest target"]);
  render(blocked("latest target"));
  assert.equal(saves, 1, "a render before router state updates must not restart departure");

  render({ state: "unblocked" });
  pendingSave = deferred();
  render(blocked("cancelled target"));
  render({ state: "unblocked" });
  pendingSave.resolve();
  await flush();
  assert.deepEqual(decisions, ["latest target"]);

  pendingSave = deferred();
  render(blocked("unmounted target"));
  for (const slot of slots) slot.cleanup?.();
  pendingSave.resolve();
  await flush();
  assert.deepEqual(decisions, ["latest target"]);
});

test("save requests during cache revalidation never mark dirty and settle waiters immediately", () => {
  type Slot = { current?: unknown; value?: unknown; deps?: unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  const changed = (slot: Slot | undefined, deps: unknown[]) =>
    !slot?.deps || deps.some((dep, i) => !Object.is(dep, slot.deps?.[i]));
  const noop = () => {};
  const useEffect = (callback: () => undefined | (() => void), deps: unknown[]) => {
    const index = cursor++;
    const previous = slots[index];
    if (!changed(previous, deps)) return;
    slots[index] = { deps };
    effects.push(() => {
      previous?.cleanup?.();
      slots[index].cleanup = callback();
    });
  };
  const hooks = {
    useRef(value: unknown) {
      const index = cursor++;
      slots[index] ??= { current: value };
      return slots[index];
    },
    useState(value: unknown) {
      const index = cursor++;
      slots[index] ??= { value };
      return [
        slots[index].value,
        (next: unknown) => {
          slots[index].value = next;
        },
      ];
    },
    useCallback(callback: unknown, deps: unknown[]) {
      const index = cursor++;
      if (changed(slots[index], deps)) slots[index] = { value: callback, deps };
      return slots[index].value;
    },
    useEffectEvent: (callback: () => void) => callback,
    useEffect,
    useLayoutEffect: useEffect,
  };
  let markDirtyCalls = 0;
  let saveCalls = 0;
  let saveRequestHandler: ((requestId?: string, dirtyOnly?: boolean) => void) | undefined;
  const savedIds: Array<string | undefined> = [];
  const errorIds: Array<string | undefined> = [];
  const queue = {
    isDirty: () => markDirtyCalls > 0,
    markDirty: () => {
      markDirtyCalls++;
    },
    async save() {
      saveCalls++;
    },
  };
  const module = { exports: {} as { TldrawCanvas: (props: object) => void } };
  const dependencies: Record<string, unknown> = {
    react: hooks,
    "@/env": { env: { VITE_SELF_HOST_MODE: false } },
    "react/jsx-runtime": { jsx: noop, jsxs: noop },
    "react-i18next": { useTranslation: () => ({ t: noop }) },
    "react-router": { useBlocker: () => ({ state: "unblocked" }) },
    sonner: { toast: { success: noop, error: noop } },
    "@/stores/use-ai-store": {
      useAIStore: (select?: (state: { setProjectId: typeof noop }) => unknown) => {
        const state = { setProjectId: noop };
        return select ? select(state) : state;
      },
    },
    "@/stores/use-generation-task-store": { useGenerationTaskStore: () => noop },
    "@/stores/use-agent-store": {
      AGENT_PANEL_MAXIMIZED_MAX_WIDTH: 960,
      useAgentStore: Object.assign(
        (select: (state: object) => unknown) =>
          select({
            isOpen: true,
            agentPanelWidth: 400,
            agentPanelSide: "left",
            isMaximized: false,
          }),
        { getState: () => ({ openPanel: noop, setEditor: noop }) },
      ),
    },
    "@/stores/use-canvas-rail-store": {
      LEFT_RESOURCE_DRAWER_WIDTH: 320,
      RIGHT_DRAWER_WIDTH: 280,
      useCanvasRailStore: (select: (state: object) => unknown) =>
        select({ leftDrawer: null, rightDrawer: null }),
    },
    "@/providers/theme-provider": { useTheme: () => ({ resolvedTheme: "dark" }) },
    "@/lib/pending-generation-draft-storage": { hasPendingGenerationDraft: () => false },
    "@/lib/canvas-save-queue": { createCanvasSaveQueue: () => queue, saveBeforeCanvasDeparture },
    "@/lib/canvas-events": {
      onCanvasSaveRequest: (handler: (requestId?: string, dirtyOnly?: boolean) => void) => {
        saveRequestHandler = handler;
        return noop;
      },
      notifyCanvasSaved: (requestId?: string) => savedIds.push(requestId),
      notifyCanvasSaveError: (_err: Error, requestId?: string) => errorIds.push(requestId),
    },
    "@/hooks/use-prevent-browser-zoom": { usePreventBrowserZoom: noop },
    "./canvas-background-themes": { useCanvasBackgroundTheme: () => ({ theme: {} }) },
  };
  runInNewContext(
    transformSync(readFileSync(new URL("./tldraw-canvas.tsx", import.meta.url), "utf8"), {
      loader: "tsx",
      format: "cjs",
      jsx: "automatic",
    }).code,
    {
      module,
      require: (name: string) => dependencies[name] ?? {},
      window: { addEventListener: noop, removeEventListener: noop, innerWidth: 1440 },
      setTimeout: () => 1,
      clearTimeout: noop,
    },
  );
  cursor = 0;
  module.exports.TldrawCanvas({
    projectId: "project",
    isRevalidatingCache: true,
    onSave: () => Promise.resolve(),
  });
  for (const effect of effects.splice(0)) effect();
  assert.ok(saveRequestHandler, "onCanvasSaveRequest must register");

  // Non-dirtyOnly save request (Cmd+S / GenerationTaskSync / seeder) during cache preview
  saveRequestHandler("req-explicit", false);
  assert.equal(markDirtyCalls, 0, "must not mark editor dirty while revalidating cache");
  assert.equal(saveCalls, 0, "must not upload cached snapshot while revalidating cache");
  assert.deepEqual(errorIds, ["req-explicit"], "waiters must reject immediately, not hang 30s");

  // dirtyOnly save request during cache preview settles cleanly without saving
  saveRequestHandler("req-dirty-only", true);
  assert.equal(markDirtyCalls, 0);
  assert.equal(saveCalls, 0);
  assert.deepEqual(savedIds, ["req-dirty-only"]);
});

function mountTldrawCanvasForSaveTests(options: {
  selfHost?: boolean;
  width?: number;
  pendingDraft?: boolean;
  initialSnapshot: {
    document: { schema: Record<string, unknown>; store: Record<string, unknown> };
    session: Record<string, unknown>;
  };
  onSave: (
    payload: Record<string, unknown>,
  ) => Promise<{ canvasRevision?: number; reviewRevision?: number } | undefined>;
  onFetchLatestProject?: () => Promise<{ canvasData: unknown; canvasRevision?: number } | null>;
}) {
  type Slot = { current?: unknown; value?: unknown; deps?: unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  const changed = (slot: Slot | undefined, deps: unknown[]) =>
    !slot?.deps || deps.some((dep, i) => !Object.is(dep, slot.deps?.[i]));
  const noop = () => {};
  const useEffect = (callback: () => undefined | (() => void), deps: unknown[]) => {
    const index = cursor++;
    const previous = slots[index];
    if (!changed(previous, deps)) return;
    slots[index] = { deps };
    effects.push(() => {
      previous?.cleanup?.();
      slots[index].cleanup = callback();
    });
  };
  const hooks = {
    useRef(value: unknown) {
      const index = cursor++;
      slots[index] ??= { current: value };
      return slots[index];
    },
    useState(value: unknown) {
      const index = cursor++;
      slots[index] ??= { value };
      return [
        slots[index].value,
        (next: unknown) => {
          slots[index].value = typeof next === "function" ? next(slots[index].value) : next;
        },
      ];
    },
    useCallback(callback: unknown, deps: unknown[]) {
      const index = cursor++;
      if (changed(slots[index], deps)) slots[index] = { value: callback, deps };
      return slots[index].value;
    },
    useEffectEvent: (callback: () => void) => callback,
    useEffect,
    useLayoutEffect: useEffect,
  };

  let currentSnapshot = structuredClone(options.initialSnapshot);
  let docListener:
    | ((entry: {
        changes: {
          added: Record<string, unknown>;
          updated: Record<string, [unknown, unknown]>;
          removed: Record<string, unknown>;
        };
      }) => void)
    | undefined;
  let saveRequestHandler: ((requestId?: string, dirtyOnly?: boolean) => void) | undefined;
  let onMountHandler: ((editor: unknown) => void) | undefined;
  let onSnapshotAppliedHandler:
    | ((revision: number | null, forceFullSave?: boolean) => void)
    | undefined;
  const toasts: Array<{ kind: string; message: unknown; options?: Record<string, unknown> }> = [];
  const queue = createCanvasSaveQueue();
  let autoSave: (() => void) | undefined;

  const editor = {
    user: { updateUserPreferences: noop },
    updateInstanceState: noop,
    focus: noop,
    getZoomLevel: () => 1,
    getContainer: () => ({
      style: { setProperty: noop },
      addEventListener: noop,
      removeEventListener: noop,
    }),
    sideEffects: { registerAfterCreateHandler: () => noop },
    externalContentHandlers: {},
    registerExternalContentHandler: noop,
    store: {
      listen: (cb: typeof docListener, filter?: { source?: string; scope?: string }) => {
        if (filter?.scope === "document") docListener = cb;
        return noop;
      },
      mergeRemoteChanges: (fn: () => void) => fn(),
      has: (id: string) => Object.hasOwn(currentSnapshot.document.store, id),
      remove: (ids: string[]) => {
        for (const id of ids) delete currentSnapshot.document.store[id];
      },
      put: (records: Array<{ id: string }>) => {
        for (const rec of records) currentSnapshot.document.store[rec.id] = rec;
      },
    },
  };

  const TldrawSymbol = Symbol("Tldraw");
  const CanvasInnerSymbol = Symbol("CanvasInner");
  const jsx = (type: unknown, props: Record<string, unknown>) => {
    if (type === TldrawSymbol && typeof props?.onMount === "function") {
      onMountHandler = props.onMount as (editor: unknown) => void;
    }
    if (type === CanvasInnerSymbol && typeof props?.onSnapshotApplied === "function") {
      onSnapshotAppliedHandler = props.onSnapshotApplied as (
        revision: number | null,
        forceFullSave?: boolean,
      ) => void;
    }
    return { type, props };
  };

  const module = { exports: {} as { TldrawCanvas: (props: Record<string, unknown>) => void } };
  const panelActions: string[] = [];
  const dependencies: Record<string, unknown> = {
    react: hooks,
    "@/env": { env: { VITE_SELF_HOST_MODE: options.selfHost ?? false } },
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: Symbol("Fragment") },
    "react-i18next": { useTranslation: () => ({ t: (k: string) => k }) },
    "react-router": { useBlocker: () => ({ state: "unblocked" }) },
    sonner: {
      toast: {
        success: (message: unknown, opts?: Record<string, unknown>) =>
          toasts.push({ kind: "success", message, options: opts }),
        error: (message: unknown, opts?: Record<string, unknown>) =>
          toasts.push({ kind: "error", message, options: opts }),
        dismiss: (id?: unknown) => toasts.push({ kind: "dismiss", message: id }),
      },
    },
    tldraw: {
      Tldraw: TldrawSymbol,
      getSnapshot: () => structuredClone(currentSnapshot),
      loadSnapshot: (_store: unknown, snap: typeof currentSnapshot) => {
        currentSnapshot = structuredClone(snap);
      },
    },
    "./canvas-inner": {
      CanvasInner: CanvasInnerSymbol,
      isValidSnapshot: (data: unknown) =>
        Boolean(data && typeof data === "object" && "document" in data),
    },
    "@/lib/canvas-migration": { migrateVideoShapes: noop },
    "@/lib/canvas-snapshot-migration": {
      removeTypographyShapesFromSnapshot: (snap: unknown) => ({ snapshot: snap, removedCount: 0 }),
    },
    "@/lib/canvas-layer-actions": { registerGroupDeleteProtection: () => noop },
    "@/stores/use-ai-store": {
      useAIStore: (select?: (state: { setProjectId: typeof noop }) => unknown) => {
        const state = { setProjectId: noop };
        return select ? select(state) : state;
      },
      selectUploadingCount: () => 0,
    },
    "@/stores/use-generation-task-store": { useGenerationTaskStore: () => noop },
    "@/stores/use-agent-store": {
      AGENT_PANEL_MAXIMIZED_MAX_WIDTH: 960,
      useAgentStore: Object.assign(
        (select: (state: object) => unknown) =>
          select({
            isOpen: true,
            agentPanelWidth: 400,
            agentPanelSide: "left",
            isMaximized: false,
          }),
        {
          getState: () => ({
            openPanel: () => panelActions.push("open"),
            closePanel: () => panelActions.push("close"),
            setEditor: noop,
          }),
        },
      ),
    },
    "@/stores/use-canvas-rail-store": {
      LEFT_RESOURCE_DRAWER_WIDTH: 320,
      RIGHT_DRAWER_WIDTH: 280,
      useCanvasRailStore: (select: (state: object) => unknown) =>
        select({ leftDrawer: null, rightDrawer: null }),
    },
    "@/providers/theme-provider": { useTheme: () => ({ resolvedTheme: "dark" }) },
    "@/lib/pending-generation-draft-storage": {
      hasPendingGenerationDraft: () => options.pendingDraft ?? false,
    },
    "@/lib/canvas-save-queue": { createCanvasSaveQueue: () => queue, saveBeforeCanvasDeparture },
    "@/lib/canvas-events": {
      onCanvasSaveRequest: (handler: (requestId?: string, dirtyOnly?: boolean) => void) => {
        saveRequestHandler = handler;
        return noop;
      },
      notifyCanvasSaved: noop,
      notifyCanvasSaveError: noop,
    },
    "@/hooks/use-prevent-browser-zoom": { usePreventBrowserZoom: noop },
    "./canvas-background-themes": { useCanvasBackgroundTheme: () => ({ theme: {} }) },
    "./canvas-user-preferences": { getDefaultCanvasUserPreferences: () => ({}) },
  };

  runInNewContext(
    transformSync(readFileSync(new URL("./tldraw-canvas.tsx", import.meta.url), "utf8"), {
      loader: "tsx",
      format: "cjs",
      jsx: "automatic",
    }).code,
    {
      module,
      require: (name: string) => dependencies[name] ?? {},
      window: {
        addEventListener: noop,
        removeEventListener: noop,
        innerWidth: options.width ?? 1440,
      },
      setTimeout: (callback: () => void) => {
        autoSave = callback;
        return callback;
      },
      clearTimeout: (callback: () => void) => {
        if (callback === autoSave) autoSave = undefined;
      },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: noop,
    },
  );

  const render = (props: Record<string, unknown>) => {
    cursor = 0;
    module.exports.TldrawCanvas({
      projectId: "proj-1",
      projectName: "Canvas",
      supportsCanvasDelta: true,
      isRevalidatingCache: false,
      onSave: options.onSave,
      onFetchLatestProject: options.onFetchLatestProject,
      ...props,
    });
    for (const effect of effects.splice(0)) effect();
  };

  return {
    render,
    panelActions,
    mount: (initialRevision: number) => {
      onMountHandler?.(editor);
      onSnapshotAppliedHandler?.(initialRevision, false);
    },
    addShape: (id: string, record: Record<string, unknown>) => {
      currentSnapshot.document.store[id] = record;
      docListener?.({ changes: { added: { [id]: record }, updated: {}, removed: {} } });
    },
    triggerSave: () => saveRequestHandler?.("req-1", false),
    flushAutoSave: () => {
      assert.ok(autoSave);
      const callback = autoSave;
      autoSave = undefined;
      callback();
    },
    getSnapshot: () => currentSnapshot,
    isDirty: () => queue.isDirty(),
    toasts,
  };
}

test("offline autosaves capture the latest edits once, including edits during reconnect", async () => {
  const first = deferred();
  const second = deferred();
  const saves: Record<string, unknown>[] = [];
  const canvas = mountTldrawCanvasForSaveTests({
    initialSnapshot: { document: { schema: {}, store: {} }, session: {} },
    onSave: async (payload) => {
      saves.push(payload);
      if (saves.length === 1) await first.promise;
      if (saves.length === 2) await second.promise;
      return { canvasRevision: 4 + saves.length };
    },
  });
  canvas.render({ canvasRevision: 4 });
  canvas.mount(4);
  const edit = (index: number) => {
    const id = `shape:${index}`;
    canvas.addShape(id, { id, typeName: "shape" });
    canvas.flushAutoSave();
  };
  edit(0);
  await Promise.resolve();
  for (let i = 1; i < 12; i++) edit(i);
  assert.equal(saves.length, 1);
  first.resolve();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(saves.length, 2);
  assert.equal(canvas.isDirty(), true);
  edit(12);
  second.resolve();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(
    saves.map((save) => save.baseRevision),
    [4, 5, 6],
  );
  const added = saves.map((save) => Object.keys((save.delta as { added: object }).added));
  assert.deepEqual(
    added.map((ids) => ids.length),
    [1, 11, 1],
  );
  assert.deepEqual(
    added.flat(),
    Array.from({ length: 13 }, (_, i) => `shape:${i}`),
  );
  assert.equal(canvas.isDirty(), false);
});

test("a rejected reconnect stays dirty without replaying every timer or blocking manual retry", async () => {
  const first = deferred();
  const saves: Record<string, unknown>[] = [];
  const canvas = mountTldrawCanvasForSaveTests({
    initialSnapshot: { document: { schema: {}, store: {} }, session: {} },
    onSave: async (payload) => {
      saves.push(payload);
      if (saves.length === 1) {
        await first.promise;
        throw new Error("response lost");
      }
      if (saves.length === 2) {
        throw Object.assign(new Error("conflict"), { code: "CANVAS_REVISION_CONFLICT" });
      }
      return { canvasRevision: 5 };
    },
  });
  canvas.render({ canvasRevision: 4 });
  canvas.mount(4);
  for (let i = 0; i < 5; i++) {
    const id = `shape:${i}`;
    canvas.addShape(id, { id, typeName: "shape" });
    canvas.flushAutoSave();
    await Promise.resolve();
  }
  first.resolve();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(
    saves.map((save) => save.baseRevision),
    [4, 4],
  );
  assert.equal(canvas.isDirty(), true);
  assert.ok(canvas.toasts.some((toast) => toast.message === "page.saveConflict"));
  canvas.triggerSave();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(saves.length, 3);
  assert.equal(saves[2].baseRevision, 4);
  assert.deepEqual(saves[2].document, canvas.getSnapshot().document);
  assert.equal(canvas.isDirty(), false);
});

test("only existing narrow self-hosted canvases without a pending draft start collapsed", () => {
  const snapshot = { document: { schema: {}, store: {} }, session: {} };
  for (const [selfHost, width, pendingDraft, canvasData, expected] of [
    [true, 390, false, snapshot, "close"],
    [true, 768, false, snapshot, "open"],
    [true, 390, true, snapshot, "open"],
    [true, 390, false, null, "open"],
    [false, 390, false, snapshot, "open"],
  ] as const) {
    const harness = mountTldrawCanvasForSaveTests({
      initialSnapshot: snapshot,
      selfHost,
      width,
      pendingDraft,
      onSave: async () => undefined,
    });
    harness.render({ canvasData });
    harness.render({ canvasData, canvasRevision: 1 });
    assert.deepEqual(harness.panelActions, [expected]);
  }
});

test("renaming project while canvas is dirty keeps canvasRevision intact so save succeeds", async () => {
  const savedPayloads: Array<Record<string, unknown>> = [];
  const harness = mountTldrawCanvasForSaveTests({
    initialSnapshot: {
      document: { schema: { schemaVersion: 2 }, store: { "page:1": { id: "page:1" } } },
      session: { currentPageId: "page:1" },
    },
    onSave: async (payload) => {
      savedPayloads.push(payload);
      return { canvasRevision: 4, reviewRevision: 10 };
    },
  });

  harness.render({ projectName: "Before Rename", canvasRevision: 3 });
  harness.mount(3);

  // User edits canvas (now dirty)
  harness.addShape("shape:local", { id: "shape:local", typeName: "shape", x: 10 });
  assert.equal(harness.isDirty(), true);

  // Same-tab rename updates projectName & reviewRevision, while canvasRevision stays 3
  harness.render({ projectName: "After Rename", canvasRevision: 3 });

  harness.triggerSave();
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(savedPayloads.length, 1);
  assert.equal(savedPayloads[0].baseRevision, 3);
  assert.equal((savedPayloads[0].delta as { baseRevision?: number })?.baseRevision, 3);
  assert.equal(harness.isDirty(), false);
});

test("delta 409 conflict automatically rebases local edits onto latest server snapshot and retries", async () => {
  const savedPayloads: Array<Record<string, unknown>> = [];
  let attempt = 0;
  const harness = mountTldrawCanvasForSaveTests({
    initialSnapshot: {
      document: { schema: { schemaVersion: 2 }, store: { "page:1": { id: "page:1" } } },
      session: { currentPageId: "page:1", camera: { x: 77 } },
    },
    onFetchLatestProject: async () => ({
      canvasRevision: 5,
      canvasData: {
        document: {
          schema: { schemaVersion: 2 },
          store: {
            "page:1": { id: "page:1" },
            "shape:remote": { id: "shape:remote", typeName: "shape", x: 999 },
          },
        },
        session: { currentPageId: "page:1", camera: { x: 0 } },
      },
    }),
    onSave: async (payload) => {
      savedPayloads.push(payload);
      attempt += 1;
      if (attempt === 1) {
        const err = Object.assign(new Error("Canvas revision changed"), {
          code: "CANVAS_DELTA_REVISION_MISMATCH",
        });
        throw err;
      }
      return { canvasRevision: 6, reviewRevision: 12 };
    },
  });

  harness.render({ canvasRevision: 4 });
  harness.mount(4);
  harness.addShape("shape:local", { id: "shape:local", typeName: "shape", x: 123 });

  harness.triggerSave();
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.equal(savedPayloads.length, 2, "must auto-rebase and retry once");
  assert.equal(savedPayloads[0].baseRevision, 4);
  assert.equal(savedPayloads[1].baseRevision, 5);
  assert.equal(harness.isDirty(), false);
  const store = harness.getSnapshot().document.store;
  assert.ok(store["shape:remote"], "remote edit from Tab B must be preserved");
  assert.ok(store["shape:local"], "local edit from Tab A must be preserved");
  assert.deepEqual(harness.getSnapshot().session, { currentPageId: "page:1", camera: { x: 77 } });
});

test("unmergeable 409 conflict surfaces actionable Reload latest and Overwrite server recovery", async () => {
  const savedPayloads: Array<Record<string, unknown>> = [];
  const harness = mountTldrawCanvasForSaveTests({
    initialSnapshot: {
      document: { schema: { schemaVersion: 2 }, store: { "page:1": { id: "page:1" } } },
      session: { currentPageId: "page:1" },
    },
    onFetchLatestProject: async () => ({
      canvasRevision: 9,
      canvasData: {
        document: {
          // Schema drift prevents auto-rebase and routes to actionable recovery UI.
          schema: { schemaVersion: 3 },
          store: {
            "page:1": { id: "page:1" },
            "shape:server-v3": { id: "shape:server-v3", typeName: "shape" },
          },
        },
        session: { currentPageId: "page:1" },
      },
    }),
    onSave: async (payload) => {
      savedPayloads.push(payload);
      if (!payload.forceOverwrite) {
        throw Object.assign(new Error("Canvas revision changed"), {
          code: "CANVAS_REVISION_CONFLICT",
        });
      }
      return { canvasRevision: 10, reviewRevision: 20 };
    },
  });

  harness.render({ canvasRevision: 4 });
  harness.mount(4);
  harness.addShape("shape:local", { id: "shape:local", typeName: "shape" });

  harness.triggerSave();
  await new Promise((resolve) => setTimeout(resolve, 20));

  const conflictToast = harness.toasts.find(
    (entry) => entry.kind === "error" && entry.message === "page.saveConflict",
  );
  assert.ok(conflictToast, "must show persistent actionable conflict toast");
  const action = conflictToast.options?.action as { label: string; onClick: () => void };
  const cancel = conflictToast.options?.cancel as { label: string; onClick: () => void };
  assert.equal(action.label, "page.overwriteServer");
  assert.equal(cancel.label, "page.reloadLatest");

  // 1. Clicking "Overwrite server" sends forceOverwrite: true without baseRevision and succeeds
  action.onClick();
  await new Promise((resolve) => setTimeout(resolve, 20));
  const overwritePayload = savedPayloads[savedPayloads.length - 1];
  assert.equal(overwritePayload.forceOverwrite, true);
  assert.equal(overwritePayload.baseRevision, undefined);
  assert.equal(harness.isDirty(), false);

  // 2. Clicking "Reload latest" applies latest server snapshot and clears dirty state
  harness.addShape("shape:discarded", { id: "shape:discarded", typeName: "shape" });
  assert.equal(harness.isDirty(), true);
  cancel.onClick();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(harness.isDirty(), false);
  assert.ok(harness.getSnapshot().document.store["shape:server-v3"]);
  assert.equal(harness.getSnapshot().document.store["shape:discarded"], undefined);
});
