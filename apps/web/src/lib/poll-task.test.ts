import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { pollTask } from "./poll-task";

test("polling recovers from errors and missing tasks, then stops at a terminal result", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let requests = 0;
  const errors: unknown[] = [];
  const statuses: string[] = [];
  const cancel = pollTask(
    async () => {
      requests++;
      if (requests === 1) throw new Error("offline");
      if (requests === 2) return null;
      return { status: requests === 3 ? "running" : "succeeded" };
    },
    (task) => statuses.push(task.status),
    (error) => errors.push(error),
  );
  t.after(cancel);
  for (let i = 0; i < 5; i++) {
    t.mock.timers.tick(2_000);
    await setImmediate();
  }
  assert.equal(requests, 4);
  assert.equal(errors.length, 1);
  assert.deepEqual(statuses, ["running", "succeeded"]);
});

test("polling never overlaps requests and ignores an in-flight result after cleanup", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let resolve!: (task: { status: string }) => void;
  const response = new Promise<{ status: string }>((done) => {
    resolve = done;
  });
  let requests = 0;
  const cancel = pollTask(
    () => {
      requests++;
      return response;
    },
    () => assert.fail("unmounted callback"),
    () => assert.fail("unmounted error callback"),
  );
  t.mock.timers.tick(20_000);
  assert.equal(requests, 1);
  cancel();
  resolve({ status: "running" });
  await setImmediate();
  t.mock.timers.tick(20_000);
  assert.equal(requests, 1);
});

test("cleanup cancels scheduled retries and ignores late rejections", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let reject!: (error: Error) => void;
  const response = new Promise<{ status: string }>((_done, fail) => {
    reject = fail;
  });
  let requests = 0;
  const cancel = pollTask(
    () => {
      requests++;
      return response;
    },
    () => assert.fail("unexpected task"),
    () => assert.fail("late error"),
  );
  t.mock.timers.tick(2_000);
  cancel();
  reject(new Error("offline"));
  await setImmediate();
  t.mock.timers.tick(20_000);
  assert.equal(requests, 1);
  const cancelBeforeStart = pollTask(
    async () => assert.fail("cancelled timer ran"),
    () => {},
    () => {},
  );
  cancelBeforeStart();
  t.mock.timers.tick(2_000);
});
