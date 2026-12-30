import assert from "node:assert/strict";
import test from "node:test";
import { useInputUploads } from "./use-input-uploads";

const read = () => useInputUploads.getState();

test("keeps the percent while inputs upload and forgets it afterwards", () => {
  useInputUploads.setState({ percents: {} });
  read().record([{ id: "a", inputUploadPercent: 0 }, { id: "b" }]);
  assert.deepEqual(read().percents, { a: 0 });
  read().record([{ id: "a", inputUploadPercent: 40 }]);
  assert.deepEqual(read().percents, { a: 40 });
  const before = read();
  read().record([
    { id: "a", inputUploadPercent: 40 },
    { id: "b", inputUploadPercent: null },
  ]);
  assert.equal(read(), before);
  read().record([{ id: "a", inputUploadPercent: null }]);
  assert.deepEqual(read().percents, {});
});
