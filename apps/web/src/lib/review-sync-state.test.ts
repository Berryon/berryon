import assert from "node:assert/strict";
import test from "node:test";
import type { ReviewPresence, ReviewSyncResponse } from "@repo/shared";
import {
  isReviewAccessEnded,
  mergeReviewSync,
  reviewPollDelay,
  selectReviewPresenter,
} from "./review-sync-state";

const identity = { id: "owner", name: "Owner", image: null };
const snapshot: ReviewSyncResponse = {
  project: { id: "project", name: "Project", owner: identity },
  viewer: { id: null, isOwner: false, canComment: false },
  revision: "one",
  document: { store: {}, schema: {} },
  presence: [],
  threads: [],
};
test("review sync retains a document only within the same mounted access session", () => {
  const { document, ...unchanged } = snapshot;
  assert.equal(mergeReviewSync(snapshot, unchanged).document, document);
  assert.equal(mergeReviewSync(null, unchanged).document, undefined);
  const next = { ...snapshot, revision: "two", document: { store: { updated: true }, schema: {} } };
  assert.equal(mergeReviewSync(snapshot, next).document, next.document);
});
test("review polling backs off and access loss is terminal while outages are recoverable", () => {
  assert.equal(reviewPollDelay(false, 0), 1000);
  assert.equal(reviewPollDelay(true, 0), 10000);
  assert.equal(reviewPollDelay(false, 3), 8000);
  assert.equal(reviewPollDelay(false, 8), 30000);
  for (const status of [401, 403, 404]) assert.equal(isReviewAccessEnded(status), true);
  for (const status of [undefined, 409, 429, 500, 503])
    assert.equal(isReviewAccessEnded(status), false);
});
test("follow stays with an owner window and ignores background or viewer cameras", () => {
  const camera = { x: 0, y: 0, z: 1, pageId: "page:1", screenWidth: 100, screenHeight: 100 };
  const ownerA: ReviewPresence = { connectionId: "a", user: identity, isOwner: true, camera };
  const ownerB = { ...ownerA, connectionId: "b" };
  const viewer = { ...ownerA, connectionId: "v", isOwner: false };
  assert.equal(selectReviewPresenter([viewer, ownerB, ownerA], "a"), ownerA);
  assert.equal(selectReviewPresenter([{ ...ownerA, camera: null }, ownerB], "a"), ownerB);
  assert.equal(selectReviewPresenter([viewer, { ...ownerA, camera: null }]), undefined);
});
