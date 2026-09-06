import assert from "node:assert/strict";
import test from "node:test";
import { findShapeMetaViolations } from "./check-shape-meta";

test("shape meta guard preserves sanitizers and rejects unsafe writes in TSX", () => {
  for (const value of [
    "{}",
    "resolvedMeta",
    "undefined",
    "next.meta",
    "sanitizeMeta({ source: 'image' })",
    "sanitizeSerializableMeta({ ...shape.meta }) as ImageMeta",
    "(writeGenerationBinding({}) satisfies ImageMeta)",
  ]) {
    assert.deepEqual(
      findShapeMetaViolations(`editor.createShape({ meta: ${value} });`, "example.tsx"),
      [],
    );
  }
  for (const method of ["createShape", "updateShape"]) {
    for (const value of ["{ source: 'image' }", "{ ...shape.meta }", "null", "unsafe({})"]) {
      const source = `const title = <span>🍓 中文</span>;\neditor.${method}({\n  meta: ${value},\n});`;
      const violations = findShapeMetaViolations(source, "example.tsx");
      assert.equal(violations.length, 1);
      assert.equal(violations[0].line, 3);
    }
  }
  assert.equal(
    findShapeMetaViolations(`editor['updateShape']({ 'meta': { source: 'image' } });`, "a.ts")
      .length,
    1,
  );
  assert.deepEqual(
    findShapeMetaViolations(
      "editor.createShape({ meta: unsafe() }); // shape-meta-ok: fixture",
      "a.ts",
    ),
    [],
  );
  assert.deepEqual(findShapeMetaViolations("other.method({ meta: unsafe() });", "a.ts"), []);
  assert.throws(() => findShapeMetaViolations("editor.createShape({", "broken.ts"), SyntaxError);
});
