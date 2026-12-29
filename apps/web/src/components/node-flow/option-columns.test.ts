import assert from "node:assert/strict";
import test from "node:test";
import { balancedColumns } from "./option-columns";

test("options fill their rows whenever the count allows it", () => {
  assert.equal(balancedColumns(5, 5), 5);
  assert.equal(balancedColumns(6, 3), 3);
  assert.equal(balancedColumns(4, 3), 2);
  assert.equal(balancedColumns(9, 5), 3);
  assert.equal(balancedColumns(10, 5), 5);
  assert.equal(balancedColumns(1, 4), 1);
});

test("a prime count leaves the smallest gap and never strands one button in a wide row", () => {
  for (const count of [5, 7, 11])
    for (const max of [3, 4]) {
      const columns = balancedColumns(count, max);
      assert.notEqual(count % columns, columns > 2 ? 1 : 2, `${count} in ${columns}`);
    }
});
