import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowSaveRetry, equalNodeFlowSaveSnapshot } from "./node-flow-save-retry.ts";

const tick = () => new Promise(setImmediate);
function clock() {
  let now = 0;
  let id = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  return {
    schedule(callback: () => void, delay: number) {
      const key = ++id;
      timers.set(key, { at: now + delay, callback });
      return key as unknown as ReturnType<typeof setTimeout>;
    },
    cancel(key: ReturnType<typeof setTimeout>) {
      timers.delete(key as unknown as number);
    },
    advance(ms: number) {
      now += ms;
      for (const [key, timer] of timers) {
        if (timer.at > now) continue;
        timers.delete(key);
        timer.callback();
      }
    },
    delays: () => [...timers.values()].map((timer) => timer.at - now),
  };
}

test("three failures report once; fourth failure cools down 25 seconds then automatically retries", async () => {
  const timer = clock();
  let requests = 0;
  let reports = 0;
  let recovered = 0;
  const saving: boolean[] = [];
  const retry = createNodeFlowSaveRetry({
    ...timer,
    random: () => 0,
    persist: async () => {
      if (++requests < 5) throw new Error("offline");
    },
    isDirty: () => false,
    canRetry: () => true,
    onFailed: () => reports++,
    onRecovered: () => recovered++,
    onSaving: (value) => saving.push(value),
  });
  const pending = retry.flush();
  await tick();
  assert.deepEqual(timer.delays(), [2500]);
  assert.equal(retry.flush(true), pending, "manual retry cannot bypass an active backoff");
  timer.advance(2500);
  await tick();
  assert.equal(reports, 0);
  assert.deepEqual(timer.delays(), [5000]);
  timer.advance(5000);
  await tick();
  assert.equal(reports, 1);
  assert.deepEqual(timer.delays(), [10000]);
  timer.advance(10000);
  assert.equal(await pending, false);
  assert.equal(requests, 4);
  assert.equal(reports, 1);
  assert.deepEqual(timer.delays(), [25000]);
  assert.equal(await retry.flush(), false);
  assert.equal(requests, 4, "automatic edits cannot bypass cooldown");
  timer.advance(24999);
  await tick();
  assert.equal(requests, 4);
  timer.advance(1);
  await tick();
  assert.equal(requests, 5);
  assert.equal(recovered, 1);
  assert.deepEqual(saving, [true, false, true, false]);
  assert.deepEqual(timer.delays(), []);
});

test("manual retry during cooldown starts immediately and a subsequent failure episode can report again", async () => {
  const timer = clock();
  let offline = true;
  let requests = 0;
  let reports = 0;
  const retry = createNodeFlowSaveRetry({
    ...timer,
    random: () => 1 - Number.EPSILON,
    persist: async () => {
      requests++;
      if (offline) throw new Error("offline");
    },
    isDirty: () => false,
    canRetry: () => true,
    onFailed: () => reports++,
    onRecovered() {},
    onSaving() {},
  });
  const exhaust = async () => {
    await tick();
    for (const delay of [2600, 5100, 10100]) {
      timer.advance(delay);
      await tick();
    }
  };
  const failed = retry.flush();
  await exhaust();
  assert.equal(await failed, false);
  assert.equal(reports, 1);
  offline = false;
  assert.equal(await retry.flush(true), true);
  assert.equal(requests, 5);
  assert.deepEqual(timer.delays(), []);
  offline = true;
  const second = retry.flush();
  await exhaust();
  assert.equal(await second, false);
  assert.equal(reports, 2);
  retry.dispose();
  assert.deepEqual(timer.delays(), []);
});

test("new dirtiness drains before success; conflicts and disposal stop retries", async () => {
  let dirty = true;
  let writes = 0;
  const timer = clock();
  const retry = createNodeFlowSaveRetry({
    ...timer,
    persist: async () => {
      writes++;
      dirty = writes < 2;
    },
    isDirty: () => dirty,
    canRetry: () => false,
    onFailed() {},
    onRecovered() {},
    onSaving() {},
  });
  assert.equal(await retry.flush(), true);
  assert.equal(writes, 2);
  retry.dispose();
  assert.equal(await retry.flush(true), false);
  let reports = 0;
  const conflict = createNodeFlowSaveRetry({
    ...timer,
    persist: async () => {
      throw new Error("conflict");
    },
    isDirty: () => true,
    canRetry: () => false,
    onFailed: () => reports++,
    onRecovered() {},
    onSaving() {},
  });
  assert.equal(await conflict.flush(), false);
  assert.equal(reports, 1);
  assert.deepEqual(timer.delays(), []);
});

test("unmount cancels a pending backoff and resolves its waiter without another write", async () => {
  const timer = clock();
  let requests = 0;
  const retry = createNodeFlowSaveRetry({
    ...timer,
    persist: async () => {
      requests++;
      throw new Error("offline");
    },
    isDirty: () => true,
    canRetry: () => true,
    onFailed() {},
    onRecovered() {},
    onSaving() {},
  });
  const pending = retry.flush();
  await tick();
  retry.dispose();
  assert.equal(await pending, false);
  timer.advance(100000);
  assert.equal(requests, 1);
  assert.deepEqual(timer.delays(), []);
});

test("confirmation compares schema-valid full snapshots independently of JSONB object key order", () => {
  const doc = createNodeFlowDocument();
  const reordered = JSON.parse(JSON.stringify(doc, Object.keys(doc).reverse()));
  // Reorder object keys recursively, preserving all nested fields and array ordering.
  const reorder = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(reorder);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value)
          .reverse()
          .map(([key, item]) => [key, reorder(item)]),
      );
    return value;
  };
  assert.equal(equalNodeFlowSaveSnapshot(doc, reorder(doc)), true);
  assert.equal(equalNodeFlowSaveSnapshot(doc, { ...doc, revision: 1 }), false);
  assert.equal(equalNodeFlowSaveSnapshot(doc, { ...doc, revision: 1 }, true), true);
  assert.equal(
    equalNodeFlowSaveSnapshot(doc, { ...doc, viewport: { x: 99, y: 0, zoom: 1 } }),
    false,
  );
  assert.equal(equalNodeFlowSaveSnapshot(doc, reordered), false);
  assert.equal(equalNodeFlowSaveSnapshot(doc, null), false);
});
