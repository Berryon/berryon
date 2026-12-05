import { describe, expect, it } from "vitest";
import { IDEMPOTENCY_KEY_MAX_LENGTH, validateIdempotencyKey } from "./idempotency";

describe("idempotency key validation", () => {
  it("accepts a stable key without normalizing its identity", () => {
    expect(validateIdempotencyKey("agent:run-42:tool-3")).toEqual({
      ok: true,
      value: "agent:run-42:tool-3",
    });
    expect(validateIdempotencyKey("用户-请求-一")).toEqual({
      ok: true,
      value: "用户-请求-一",
    });
  });

  it.each([
    [undefined, "required"],
    ["", "empty"],
    ["   ", "empty"],
    [42, "not_string"],
    ["a\nkey", "control_character"],
    ["x".repeat(IDEMPOTENCY_KEY_MAX_LENGTH + 1), "too_long"],
  ])("rejects invalid key %j", (input, code) => {
    expect(validateIdempotencyKey(input)).toEqual({ ok: false, code });
  });
});
