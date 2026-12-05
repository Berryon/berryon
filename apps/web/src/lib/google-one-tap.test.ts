import assert from "node:assert/strict";
import test from "node:test";
import { getGoogleOneTapCallbackURL, shouldPromptGoogleOneTap } from "./google-one-tap";

test("shouldPromptGoogleOneTap only enables the prompt for signed-out users with a client id", () => {
  assert.equal(
    shouldPromptGoogleOneTap({
      clientId: "google-client-id",
      devMockSession: false,
      hasSession: false,
      isPending: false,
      pathname: "/",
    }),
    true,
  );

  assert.equal(
    shouldPromptGoogleOneTap({
      clientId: "",
      devMockSession: false,
      hasSession: false,
      isPending: false,
      pathname: "/",
    }),
    false,
  );
});

test("shouldPromptGoogleOneTap does not prompt authenticated, pending, mock, or callback states", () => {
  assert.equal(
    shouldPromptGoogleOneTap({
      clientId: "google-client-id",
      devMockSession: false,
      hasSession: true,
      isPending: false,
      pathname: "/",
    }),
    false,
  );
  assert.equal(
    shouldPromptGoogleOneTap({
      clientId: "google-client-id",
      devMockSession: false,
      hasSession: false,
      isPending: true,
      pathname: "/",
    }),
    false,
  );
  assert.equal(
    shouldPromptGoogleOneTap({
      clientId: "google-client-id",
      devMockSession: true,
      hasSession: false,
      isPending: false,
      pathname: "/",
    }),
    false,
  );
  assert.equal(
    shouldPromptGoogleOneTap({
      clientId: "google-client-id",
      devMockSession: false,
      hasSession: false,
      isPending: false,
      pathname: "/oauth-callback",
    }),
    false,
  );
});

test("public and SPA routes prompt and preserve their current callback URL", () => {
  for (const pathname of ["/", "/zh-CN", "/ja", "/ko", "/pricing", "/app"]) {
    assert.equal(
      shouldPromptGoogleOneTap({
        clientId: "google-client-id",
        devMockSession: false,
        hasSession: false,
        isPending: false,
        pathname,
      }),
      true,
    );
    assert.equal(
      getGoogleOneTapCallbackURL({
        pathname,
        search: "?plan=pro",
        hash: "#compare",
        state: null,
      }),
      `${pathname}?plan=pro#compare`,
    );
  }
});

test("getGoogleOneTapCallbackURL uses the protected login redirect target on login", () => {
  assert.equal(
    getGoogleOneTapCallbackURL({
      pathname: "/login",
      search: "",
      hash: "",
      state: {
        from: {
          pathname: "/canvas/project-1",
          search: "?mode=edit",
          hash: "#selection",
        },
      },
    }),
    "/canvas/project-1?mode=edit#selection",
  );
});

test("review links never prompt automatic sign-in", () => {
  for (const pathname of ["/review/project/project-id", "/review/invite/invite-token"]) {
    assert.equal(
      shouldPromptGoogleOneTap({
        clientId: "client",
        devMockSession: false,
        hasSession: false,
        isPending: false,
        pathname,
      }),
      false,
    );
  }
});
