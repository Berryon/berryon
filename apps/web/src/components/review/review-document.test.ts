import assert from "node:assert/strict";
import test from "node:test";
import { createReviewDocumentSnapshot } from "./review-document";

test("review snapshots accept documents without loading an owner session", () => {
  const document = { store: { "page:page": { typeName: "page" } }, schema: { schemaVersion: 2 } };

  assert.deepEqual(createReviewDocumentSnapshot(document), { document });
  assert.equal(
    createReviewDocumentSnapshot({ document, session: { currentPageId: "page:page" } }),
    null,
  );
  assert.equal(createReviewDocumentSnapshot(null), null);
  assert.equal(createReviewDocumentSnapshot({}), null);
});
