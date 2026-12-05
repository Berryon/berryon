import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeSerializableMeta } from "./generation-binding";

/**
 * Property tests for shape meta sanitization. tldraw rejects meta that is not plain JSON, and
 * canvas state is persisted as JSON, so sanitized meta must survive a JSON round trip unchanged
 * whatever the caller passes in. Seeds are fixed so failures reproduce.
 */

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOSTILE_LEAVES: Array<() => unknown> = [
  () => undefined,
  () => Number.NaN,
  () => Number.POSITIVE_INFINITY,
  () => Number.NEGATIVE_INFINITY,
  () => () => "fn",
  () => Symbol("meta"),
  () => 10n,
  () => new Date(0),
  () => new Map([["a", 1]]),
];

function randomValue(next: () => number, depth: number, hostile: boolean): unknown {
  const roll = Math.floor(next() * (depth > 3 ? 6 : 8));
  switch (roll) {
    case 0:
      return null;
    case 1:
      return next() > 0.5;
    case 2:
      return Math.round((next() - 0.5) * 1e6) / 100;
    case 3:
      return `s${Math.floor(next() * 1000)}`;
    case 4:
    case 5:
      if (hostile && next() < 0.3) {
        return HOSTILE_LEAVES[Math.floor(next() * HOSTILE_LEAVES.length)]();
      }
      return "leaf";
    case 6:
      return Array.from({ length: Math.floor(next() * 4) }, () =>
        randomValue(next, depth + 1, hostile),
      );
    default:
      return randomRecord(next, depth + 1, hostile);
  }
}

function randomRecord(
  next: () => number,
  depth: number,
  hostile: boolean,
): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  const size = Math.floor(next() * 5);
  for (let index = 0; index < size; index += 1) {
    record[`k${Math.floor(next() * 20)}`] = randomValue(next, depth, hostile);
  }
  return record;
}

const SEEDS = Array.from({ length: 300 }, (_, index) => 7000 + index);

test("sanitized meta survives a JSON round trip unchanged", () => {
  for (const seed of SEEDS) {
    const input = randomRecord(mulberry32(seed), 0, true);
    const clean = sanitizeSerializableMeta(input);
    assert.deepEqual(JSON.parse(JSON.stringify(clean)), clean, `seed ${seed}`);
  }
});

test("sanitizing is idempotent", () => {
  for (const seed of SEEDS) {
    const clean = sanitizeSerializableMeta(randomRecord(mulberry32(seed), 0, true));
    assert.deepEqual(sanitizeSerializableMeta(clean), clean, `seed ${seed}`);
  }
});

test("plain JSON meta passes through unchanged", () => {
  for (const seed of SEEDS) {
    const input = randomRecord(mulberry32(seed), 0, false);
    assert.deepEqual(sanitizeSerializableMeta(input), input, `seed ${seed}`);
  }
});
