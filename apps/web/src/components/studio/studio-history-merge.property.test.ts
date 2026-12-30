import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import type { StudioHistoryPage, StudioMediaFact, StudioTask } from "./studio-api";
import { mergeStudioHistoryPoll } from "./studio-history-merge";

const STATUSES = [
  "awaiting_submission",
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const;

const markerTask = (id: string, status: string, marker: number): StudioTask =>
  ({ id, status, providerModel: `marker-${marker}` }) as unknown as StudioTask;

const fact = (width: number): StudioMediaFact => ({
  width,
  height: width,
  fileSize: width,
  mimeType: "image/png",
});

test("merging a poll never loses or duplicates a row and lets the last update win", () => {
  const pageSpecs = fc.array(fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 4 }), {
    minLength: 1,
    maxLength: 4,
  });
  const updateTask = fc.record({
    id: fc.oneof(
      fc
        .tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 }))
        .map(([page, row]) => `e-${page}-${row}`),
      fc.integer({ min: 0, max: 5 }).map((row) => `n-${row}`),
    ),
    status: fc.constantFrom(...STATUSES),
    marker: fc.integer({ min: 0, max: 20 }),
  });
  const updateSpecs = fc.array(
    fc.record({
      tasks: fc.array(updateTask, { maxLength: 4 }),
      mediaFacts: fc.array(
        fc.tuple(fc.constantFrom("m0", "m1", "m2"), fc.integer({ min: 1, max: 999 })),
        { maxLength: 3 },
      ),
    }),
    { maxLength: 3 },
  );

  fc.assert(
    fc.property(pageSpecs, updateSpecs, (pageMarkers, updateSpecList) => {
      const pages: StudioHistoryPage[] = pageMarkers.map(
        (markers, pageIndex): StudioHistoryPage => ({
          tasks: markers.map((marker, row) =>
            markerTask(`e-${pageIndex}-${row}`, "running", marker),
          ),
          nextCursor: { createdAt: `c-${pageIndex}`, id: `c-${pageIndex}` },
          mediaFacts: pageIndex === 0 ? { m0: fact(10), keep: fact(11) } : { m1: fact(12) },
        }),
      );
      const updates: StudioHistoryPage[] = updateSpecList.map((spec, index) => ({
        tasks: spec.tasks.map((entry) => markerTask(entry.id, entry.status, entry.marker)),
        nextCursor: { createdAt: `u-${index}`, id: `u-${index}` },
        mediaFacts: Object.fromEntries(spec.mediaFacts.map(([key, width]) => [key, fact(width)])),
      }));

      const merged = mergeStudioHistoryPoll(pages, updates);
      const output = merged.flatMap((page) => page.tasks);
      const outputIds = output.map((task) => task.id);
      assert.equal(new Set(outputIds).size, outputIds.length, "duplicate task id");

      const inputIds = new Set(pages.flatMap((page) => page.tasks.map((task) => task.id)));
      for (const id of inputIds) assert.ok(outputIds.includes(id), `lost task ${id}`);

      const lastUpdates = new Map<string, StudioTask>();
      const updateOrder: string[] = [];
      for (const update of updates) {
        for (const task of update.tasks) {
          if (!lastUpdates.has(task.id)) updateOrder.push(task.id);
          lastUpdates.set(task.id, task);
        }
      }
      for (const [id, expected] of lastUpdates) {
        const row = output.find((task) => task.id === id);
        assert.ok(row, `missing updated task ${id}`);
        assert.equal(row.providerModel, expected.providerModel);
        assert.equal(row.status, expected.status);
      }
      for (const page of pages) {
        for (const original of page.tasks) {
          if (lastUpdates.has(original.id)) continue;
          assert.equal(
            output.find((task) => task.id === original.id),
            original,
            `unchanged task ${original.id} was replaced`,
          );
        }
      }
      for (const id of updateOrder) {
        if (inputIds.has(id)) continue;
        assert.ok(
          merged[0]?.tasks.some((task) => task.id === id),
          `new task ${id} was not prepended to page one`,
        );
      }

      assert.equal(merged.length, pages.length);
      merged.forEach((page, index) => {
        assert.deepEqual(page.nextCursor, pages[index]?.nextCursor);
      });

      const mergedFacts = Object.assign({}, ...merged.map((page) => page.mediaFacts)) as Record<
        string,
        StudioMediaFact
      >;
      const lastFacts = new Map<string, StudioMediaFact>();
      for (const update of updates) {
        for (const [id, value] of Object.entries(update.mediaFacts)) lastFacts.set(id, value);
      }
      for (const [id, expected] of lastFacts) {
        assert.deepEqual(mergedFacts[id], expected, `stale media fact ${id}`);
      }
      if (!lastFacts.has("keep")) assert.deepEqual(mergedFacts.keep, fact(11));
    }),
    { seed: 20261229 },
  );
});
