import { describe, expect, it } from "vitest";
import { isValidUploadKey } from "./upload-key";

const prefix = "assets/user-1/";

describe("isValidUploadKey", () => {
  it("accepts keys under the expected prefix", () => {
    expect(isValidUploadKey("assets/user-1/upload.png", prefix)).toBe(true);
    expect(isValidUploadKey("assets/user-1/nested/upload.png", prefix)).toBe(true);
  });

  it.each([
    "assets/user-2/upload.png",
    "assets/user-1/",
    "assets/user-1",
    "assets/user-1/../other/upload.png",
    "assets/user-1/nested/../../assets/user-2/upload.png",
    "assets/user-1/./upload.png",
    "assets/user-1//upload.png",
    "assets/user-1/nested/upload.png/",
    "assets/user-1/nested\\..\\upload.png",
    "assets/user-1/upload\u0000.png",
  ])("rejects unsafe key %s", (key) => {
    expect(isValidUploadKey(key, prefix)).toBe(false);
  });
});
