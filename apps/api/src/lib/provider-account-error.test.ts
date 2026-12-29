import { describe, expect, it } from "vitest";
import { getProviderAccountError } from "./provider-account-error";

describe("getProviderAccountError", () => {
  it.each([
    [{ status: 401 }, "key"],
    [{ statusCode: 401, message: "Authentication Fails" }, "key"],
    [{ statusCode: 402, message: "Payment Required" }, "balance"],
    [{ status: 403, message: "User is locked. Reason: Exhausted balance." }, "balance"],
    [{ statusCode: 429, message: "You exceeded your current quota" }, "balance"],
    [{ status: 403, message: "Forbidden" }, null],
    [{ status: 500 }, null],
    [null, null],
  ])("reads %o as %s", (error, expected) => {
    expect(getProviderAccountError(error)).toBe(expected);
  });
});
