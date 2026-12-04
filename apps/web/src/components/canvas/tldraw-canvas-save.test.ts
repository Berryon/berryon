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
  const two = queue.save(async () => {
    starts.push(2);
  });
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
      useAgentStore: Object.assign(
        (select: (state: object) => unknown) => select({ isOpen: true, agentPanelWidth: 400 }),
        { getState: () => ({ openPanel: noop, setEditor: noop }) },
      ),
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
      window: { addEventListener: noop, removeEventListener: noop },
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
