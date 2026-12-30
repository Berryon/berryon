import assert from "node:assert/strict";
import test from "node:test";
import type { FilmLiveItem, FilmLiveTrack } from "./node-flow-film-live";
import { drawFilmLive } from "./node-flow-film-live-draw";

function screen() {
  const words: { text: string; x: number; y: number }[] = [];
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy(
    {
      measureText: (text: string) => ({ width: [...text].length * 20 }),
      fillText: (text: string, x: number, y: number) => {
        if (text) words.push({ text, x, y });
      },
      createLinearGradient: () => gradient,
    } as Record<string, unknown>,
    { get: (target, key: string) => target[key] ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, words };
}

const item = (patch: Partial<FilmLiveItem>): FilmLiveItem => ({
  kind: "chat",
  at: 0,
  time: 0,
  lane: 0,
  text: "",
  ...patch,
});
const track = (items: FilmLiveItem[]): FilmLiveTrack => ({
  host: "Friar Sand",
  note: "Logistics",
  viewers: "72K",
  avatarUrl: null,
  items,
  captions: [],
});
const drawn = (items: FilmLiveItem[], seconds: number) => {
  const { ctx, words } = screen();
  drawFilmLive(ctx, track(items), seconds, 1080, 1920, null);
  return words;
};

test("the chat keeps the five latest messages, newest at the bottom", () => {
  const items = Array.from({ length: 7 }, (_, n) =>
    item({ name: "Pig", text: `m${n}`, time: n, kind: n === 6 ? "join" : "chat" }),
  );
  const words = drawn(items, 6.5);
  const messages = words.filter(({ text }) => /m\d/.test(text));
  assert.deepEqual(
    messages.sort((a, b) => a.y - b.y).map(({ text }) => text),
    ["m2", "m3", "m4", "m5", "Pig m6"],
  );
  assert.equal(drawn(items, 0.5).filter(({ text }) => /m\d/.test(text)).length, 1);
});

test("floating comments cross from right to left and then leave", () => {
  const float = [item({ kind: "float", text: "poor man", time: 1, lane: 2 })];
  const x = (seconds: number) => drawn(float, seconds).find(({ text }) => text === "poor man")?.x;
  assert.equal(x(0.5), undefined);
  assert.ok(x(1.2)! > x(4)!);
  assert.equal(x(7), undefined);
});

test("a gift counts up and disappears", () => {
  const gift = [item({ kind: "gift", name: "Pig", text: "hearts", icon: "💗", count: 520 })];
  const count = (seconds: number) =>
    drawn(gift, seconds).find(({ text }) => text.startsWith("×"))?.text;
  assert.notEqual(count(0.3), "×520");
  assert.equal(count(1.5), "×520");
  assert.equal(count(3), undefined);
});

test("a long message takes a second line before it is shortened", () => {
  const long = [item({ name: "A".repeat(24), text: "one two three four five six seven" })];
  const words = drawn(long, 1).filter(({ text }) => /A|one|seven/.test(text));
  const [first, second] = words.filter(({ text }) => !text.includes("A"));
  assert.equal(`${first?.text} ${second?.text}`, "one two three four five six seven");
  assert.ok(second!.y > first!.y);
  assert.match(words.find(({ text }) => text.includes("A"))!.text, /…: $/);
  const endless = drawn([item({ name: "B", text: "b".repeat(60) })], 1);
  assert.ok(endless.some(({ text }) => /^b+…$/.test(text)));
});
