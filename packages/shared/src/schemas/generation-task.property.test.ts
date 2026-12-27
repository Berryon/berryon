import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { browseGenerationTasksSchema } from "./generation-task";

const projectId = "00000000-0000-4000-8000-000000000001";
const timestampSchema = z.string().datetime();
const idSchema = z.guid();

const validTimestamp = fc
  .date({
    min: new Date("2000-01-01T00:00:00Z"),
    max: new Date("2100-01-01T00:00:00Z"),
    noInvalidDate: true,
  })
  .map((date) => date.toISOString().replace(/\.(\d{3})Z$/, ".$1000Z"));
const validCursor = fc
  .tuple(validTimestamp, fc.uuid())
  .map(([timestamp, id]) => `${timestamp}|${id}`);
const cursorPart = fc.string({ maxLength: 40 }).filter((value) => !value.includes("|"));

function parseCursor(cursor: string) {
  return browseGenerationTasksSchema.safeParse({ projectId, cursor });
}

describe("browseGenerationTasksSchema cursor properties", () => {
  it("accepts generated microsecond timestamps with UUID ids and null cursors", () => {
    expect(browseGenerationTasksSchema.safeParse({ projectId }).success).toBe(true);
    fc.assert(
      fc.property(validCursor, (cursor) => {
        expect(parseCursor(cursor).success).toBe(true);
      }),
    );
  });

  it("accepts a cursor if and only if both halves are valid timestamp and UUID values", () => {
    fc.assert(
      fc.property(cursorPart, cursorPart, (timestamp, id) => {
        const expected =
          timestampSchema.safeParse(timestamp).success && idSchema.safeParse(id).success;
        expect(parseCursor(`${timestamp}|${id}`).success).toBe(expected);
      }),
    );
  });

  it("rejects observed malformed cursors", () => {
    for (const cursor of [
      "' OR 1=1 --|00000000-0000-0000-0000-000000000000",
      "2026-01-01T00:00:00.000Z' OR '1'='1|00000000-0000-0000-0000-000000000000",
      "2026-01-01T00:00:00.000Z|' OR 1=1--",
      "not-a-valid-cursor",
    ]) {
      expect(parseCursor(cursor).success).toBe(false);
    }
  });
});
