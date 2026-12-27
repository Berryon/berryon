import { afterEach, describe, expect, it } from "vitest";
import {
  extractSessionCookieKey,
  getCachedSession,
  invalidateSessionCacheForUser,
  invalidateSessionCookieKey,
  invalidateSessionTokenCache,
  setCachedSession,
} from "./session-cache";

describe("session-cache targeted invalidation", () => {
  afterEach(() => {
    invalidateSessionTokenCache();
  });

  it("evicts only the signing-out session token without invalidating other users", () => {
    const tokenA1 = "token-user-a-device-1";
    const tokenA2 = "token-user-a-device-2";
    const tokenB = "token-user-b-device-1";

    setCachedSession(tokenA1, "user-a", { user: { id: "user-a" } });
    setCachedSession(tokenA2, "user-a", { user: { id: "user-a" } });
    setCachedSession(tokenB, "user-b", { user: { id: "user-b" } });

    const extracted = extractSessionCookieKey(
      new Headers({ cookie: `foo=bar; __Secure-better-auth.session_token=${tokenA1}; baz=1` }),
    );
    expect(extracted).toBe(tokenA1);

    invalidateSessionCookieKey(extracted!);

    expect(getCachedSession(tokenA1)).toBeUndefined();
    expect(getCachedSession(tokenA2)).toEqual({ user: { id: "user-a" } });
    expect(getCachedSession(tokenB)).toEqual({ user: { id: "user-b" } });
  });

  it("evicts all sessions for one user on ban/revocation while preserving other users", () => {
    setCachedSession("tok-a-1", "user-a", { user: { id: "user-a" } });
    setCachedSession("tok-a-2", "user-a", { user: { id: "user-a" } });
    setCachedSession("tok-b-1", "user-b", { user: { id: "user-b" } });

    invalidateSessionCacheForUser("user-a");

    expect(getCachedSession("tok-a-1")).toBeUndefined();
    expect(getCachedSession("tok-a-2")).toBeUndefined();
    expect(getCachedSession("tok-b-1")).toEqual({ user: { id: "user-b" } });
  });
});
