import assert from "node:assert/strict";
import test from "node:test";
import { removeTypographyShapesFromSnapshot } from "./canvas-snapshot-migration";

test("removeTypographyShapesFromSnapshot strips legacy typography records before tldraw load", () => {
  const snapshot = {
    document: {
      store: {
        "page:page": { id: "page:page", typeName: "page" },
        "shape:text": {
          id: "shape:text",
          typeName: "shape",
          type: "text",
          parentId: "page:page",
        },
        "shape:typography": {
          id: "shape:typography",
          typeName: "shape",
          type: "typography",
          parentId: "page:page",
        },
        "binding:typography": {
          id: "binding:typography",
          typeName: "binding",
          fromId: "shape:typography",
          toId: "shape:text",
        },
        "binding:text": {
          id: "binding:text",
          typeName: "binding",
          fromId: "shape:text",
          toId: "shape:other",
        },
      },
    },
    session: { currentPageId: "page:page" },
  };

  const result = removeTypographyShapesFromSnapshot(snapshot);

  assert.equal(result.removedCount, 1);
  assert.ok(result.snapshot.document.store["shape:text"]);
  assert.ok(result.snapshot.document.store["binding:text"]);
  assert.equal(result.snapshot.document.store["shape:typography"], undefined);
  assert.equal(result.snapshot.document.store["binding:typography"], undefined);
  assert.ok(snapshot.document.store["shape:typography"]);
});
