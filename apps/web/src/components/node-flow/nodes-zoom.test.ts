import assert from "node:assert/strict";
import test from "node:test";
import { shareNodeFlowZoom } from "./nodes-zoom";

type Store = Parameters<typeof shareNodeFlowZoom>[0];

function canvas() {
  const values = new Map<string, string>();
  const listeners = new Set<(state: unknown) => void>();
  const domNode = {
    style: { setProperty: (key: string, value: string) => values.set(key, value) },
  };
  const state = (zoom: number) => ({ domNode, transform: [0, 0, zoom] });
  let current = state(1);
  const store = {
    getState: () => current,
    subscribe: (listener: (state: unknown) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as Store;
  return {
    store,
    values,
    listeners,
    zoom(value: number) {
      current = state(value);
      for (const listener of listeners) listener(current);
    },
  };
}

test("every node shares one subscription and the last one ends it", () => {
  const { store, listeners } = canvas();
  const first = shareNodeFlowZoom(store);
  const second = shareNodeFlowZoom(store);
  assert.equal(listeners.size, 1);
  first();
  assert.equal(listeners.size, 1);
  second();
  assert.equal(listeners.size, 0);
});

test("labels keep their screen size and stop growing at the far end of the zoom range", () => {
  const { store, values, zoom } = canvas();
  const stop = shareNodeFlowZoom(store);
  zoom(0.5);
  assert.equal(values.get("--canvas-inv-zoom"), "2");
  assert.equal(values.get("--canvas-zoom"), "0.5");
  zoom(0.15);
  assert.equal(values.get("--canvas-inv-zoom"), "4");
  stop();
});
