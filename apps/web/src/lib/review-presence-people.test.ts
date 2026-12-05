import assert from "node:assert/strict";
import test from "node:test";
import type { ReviewPresence } from "@repo/shared";
import {
  getReviewGuestNumber,
  getReviewPeople,
  isSelfReviewPresence,
  reviewPresenceColor,
  reviewPresenceKey,
} from "./review-presence-people";

const user = { id: "owner", name: "Owner", image: null };
const camera = { x: 0, y: 0, z: 1, pageId: "page:1", screenWidth: 100, screenHeight: 100 };
const owner: ReviewPresence = { connectionId: "first", user, isOwner: true, camera: null };
const guest: ReviewPresence = { connectionId: "guest-a", user: null, isOwner: false, camera: null };

test("people preserve first order while choosing a camera with cursor across user tabs", () => {
  const active = { ...owner, connectionId: "active", camera };
  const cursor = {
    ...active,
    connectionId: "cursor",
    camera: { ...camera, cursor: { x: 1, y: 2 } },
  };
  assert.deepEqual(getReviewPeople([owner, guest, active]), [active, guest]);
  assert.deepEqual(getReviewPeople([owner, guest, active, cursor, active]), [cursor, guest]);
  assert.deepEqual(getReviewPeople([cursor, active, owner]), [cursor]);
});

test("guests stay separate and current identity excludes all authenticated tabs or one guest", () => {
  const guestB = { ...guest, connectionId: "guest-b" };
  const anotherUser = { ...owner, user: { ...user, id: "viewer" }, connectionId: "viewer-tab" };
  const anotherTab = { ...owner, connectionId: "owner-tab" };
  assert.deepEqual(getReviewPeople([guest, guestB]), [guest, guestB]);
  assert.equal(getReviewGuestNumber(guest, [guestB, owner, guest]), 1);
  assert.equal(getReviewGuestNumber(guest, [guest, owner, guestB]), 1);
  assert.equal(getReviewGuestNumber(guestB, [guest, owner, guestB]), 2);
  assert.equal(getReviewGuestNumber(guestB, [guestB, owner, guest]), 2);
  assert.equal(getReviewGuestNumber(owner, [guest, owner, guestB]), 0);
  assert.deepEqual(
    [owner, anotherTab, guest, anotherUser].filter(
      (person) => !isSelfReviewPresence(person, user.id),
    ),
    [guest, anotherUser],
  );
  assert.equal(isSelfReviewPresence(guest, null, "guest-a"), true);
  assert.equal(isSelfReviewPresence(guestB, null, "guest-a"), false);
  assert.equal(isSelfReviewPresence(guest, null), false);
  assert.equal(isSelfReviewPresence(owner, null, owner.connectionId), false);
});

test("participant color is identity-stable across connections and participant reordering", () => {
  const anotherTab = { ...owner, connectionId: "second", user: { ...user, name: "New name" } };
  assert.equal(reviewPresenceKey(owner), reviewPresenceKey(anotherTab));
  assert.notEqual(
    reviewPresenceKey(guest),
    reviewPresenceKey({ ...guest, connectionId: "guest-b" }),
  );
  assert.equal(reviewPresenceColor(owner), reviewPresenceColor(anotherTab));
  assert.equal(
    reviewPresenceColor(getReviewPeople([guest, anotherTab])[1]),
    reviewPresenceColor(owner),
  );
  assert.equal(reviewPresenceColor({ ...guest }), reviewPresenceColor(guest));
  assert.match(reviewPresenceColor(guest), /^#[0-9a-f]{6}$/);
});
