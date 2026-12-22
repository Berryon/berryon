import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isValidUploadKey } from "./upload-key";

const characters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-".split("");
const safeSegment = fc
  .array(fc.constantFrom(...characters), { minLength: 1, maxLength: 8 })
  .map((chars) => chars.join(""))
  .filter((segment) => segment !== "." && segment !== "..");
const unsafeSegment = fc.constantFrom("..", ".", "", "a\\b", "bad\u0000name", "line\nbreak");

describe("isValidUploadKey properties", () => {
  it("accepts keys made of safe segments under the expected prefix", () => {
    fc.assert(
      fc.property(safeSegment, safeSegment, (owner, name) => {
        expect(isValidUploadKey(`assets/${owner}/${name}.png`, `assets/${owner}/`)).toBe(true);
      }),
    );
  });

  it("rejects any key containing an unsafe segment or character", () => {
    fc.assert(
      fc.property(
        fc.array(safeSegment, { maxLength: 3 }),
        fc.array(safeSegment, { maxLength: 3 }),
        unsafeSegment,
        (before, after, unsafe) => {
          const key = `assets/user/${[...before, unsafe, ...after].join("/")}`;
          expect(isValidUploadKey(key, "assets/user/")).toBe(false);
        },
      ),
    );
  });

  it("rejects keys outside the expected prefix", () => {
    fc.assert(
      fc.property(safeSegment, safeSegment, (owner, name) => {
        expect(isValidUploadKey(`assets/${owner}/${name}.png`, `assets/${owner}-other/`)).toBe(
          false,
        );
      }),
    );
  });
});
