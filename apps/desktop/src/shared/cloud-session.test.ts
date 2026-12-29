import { expect, it } from "vitest";
import { parseCloudSession } from "./cloud-session";

const session = {
  apiOrigin: "https://api.berryon.ai",
  token: "abc",
  accountId: "user",
  aiSource: "cloud",
  appVersion: "1.0.0",
};

it("accepts a complete session and drops unknown fields", () => {
  expect(parseCloudSession({ ...session, extra: 1 })).toEqual(session);
  expect(parseCloudSession({ ...session, aiSource: null })?.aiSource).toBeNull();
});

it.each([
  null,
  "session",
  { ...session, apiOrigin: "https://api.berryon.ai/path" },
  { ...session, apiOrigin: "nope" },
  { ...session, token: "" },
  { ...session, accountId: undefined },
  { ...session, aiSource: "other" },
  { ...session, appVersion: 1 },
])("rejects %o", (value) => {
  expect(parseCloudSession(value)).toBeNull();
});
