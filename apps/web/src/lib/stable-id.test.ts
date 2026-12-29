import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { stableId } from "./stable-id";

test("the same value always gives the same UUID, whatever its key order", async () => {
  const id = await stableId(["a", { x: 1, y: 2 }]);
  assert.ok(z.uuid().safeParse(id).success);
  assert.equal(await stableId(["a", { y: 2, x: 1 }]), id);
  assert.notEqual(await stableId(["b", { x: 1, y: 2 }]), id);
});
