import assert from "node:assert/strict";
import test from "node:test";
import { defaultTextLayout, getTextLayout, supportedWeight, textLayoutSchema } from "./text-layout";

test("text layout survives JSON round trips, rejects invalid metadata and respects actual font weights", () => {
  const layout = { ...defaultTextLayout, fontSize: 48, letterSpacing: 4 };
  assert.deepEqual(
    getTextLayout(JSON.parse(JSON.stringify({ meta: { textLayout: layout } }))),
    layout,
  );
  assert.equal(getTextLayout({ meta: {} }), null);
  for (const patch of [
    { fontId: "unknown" },
    { fontSize: Infinity },
    { fontSize: 0 },
    { color: "url(x)" },
  ])
    assert.equal(textLayoutSchema.safeParse({ ...layout, ...patch }).success, false);
  assert.equal(supportedWeight("smiley-sans", 900), 400);
  assert.equal(supportedWeight("noto-sans-sc", 700), 700);
});
