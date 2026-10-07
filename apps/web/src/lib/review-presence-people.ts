import type { ReviewPresence } from "@repo/shared";

export function reviewPresenceKey(person: ReviewPresence): string {
  return person.user ? `user:${person.user.id}` : `guest:${person.connectionId}`;
}

export function getReviewGuestNumber(person: ReviewPresence, presence: ReviewPresence[]): number {
  if (person.user) return 0;
  const guestIds = presence
    .filter((peer) => !peer.user)
    .map(reviewPresenceKey)
    .sort();
  return guestIds.indexOf(reviewPresenceKey(person)) + 1;
}

export function getReviewPeople(presence: ReviewPresence[]): ReviewPresence[] {
  const people = new Map<string, ReviewPresence>();
  const rank = (person: ReviewPresence) =>
    Number(!!person.camera) + Number(!!person.camera?.cursor);
  for (const person of presence) {
    const key = reviewPresenceKey(person);
    const current = people.get(key);
    if (!current || rank(person) > rank(current)) people.set(key, person);
  }
  return [...people.values()];
}

export function isSelfReviewPresence(
  person: ReviewPresence,
  viewerId: string | null,
  connectionId?: string,
): boolean {
  if (person.user) return person.user.id === viewerId;
  return person.connectionId === connectionId;
}

/** Light label backgrounds retain readable dark text in either app theme. */
export function reviewPresenceColor(person: ReviewPresence): string {
  const colors = ["#fca5a5", "#fdba74", "#fde047", "#86efac", "#67e8f9", "#c4b5fd"];
  const key = reviewPresenceKey(person);
  let hash = 0;
  for (const character of key) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length];
}
