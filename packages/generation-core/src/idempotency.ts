export const IDEMPOTENCY_KEY_MAX_LENGTH = 200;

export type IdempotencyKeyErrorCode =
  | "required"
  | "not_string"
  | "empty"
  | "too_long"
  | "control_character";

export type IdempotencyKeyValidation =
  | { ok: true; value: string }
  | { ok: false; code: IdempotencyKeyErrorCode };

export function validateIdempotencyKey(input: unknown): IdempotencyKeyValidation {
  if (input === undefined || input === null) {
    return { ok: false, code: "required" };
  }

  if (typeof input !== "string") {
    return { ok: false, code: "not_string" };
  }

  if (input.trim().length === 0) {
    return { ok: false, code: "empty" };
  }

  if (Array.from(input).length > IDEMPOTENCY_KEY_MAX_LENGTH) {
    return { ok: false, code: "too_long" };
  }

  if (
    [...input].some((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint <= 31 || codePoint === 127;
    })
  ) {
    return { ok: false, code: "control_character" };
  }

  return { ok: true, value: input };
}
