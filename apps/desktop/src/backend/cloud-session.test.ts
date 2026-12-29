import { expect, it, vi } from "vitest";
import { applyCloudSession } from "./cloud-session";

vi.mock("@repo/api/desktop-runtime", () => ({}));

it("passes valid sessions on, clears invalid ones and never logs the token", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const setSession = vi.fn();
  const session = {
    apiOrigin: "https://api.berryon.ai",
    token: "secret",
    accountId: "user",
    aiSource: "byok",
    appVersion: "1.0.0",
  };
  applyCloudSession(session, setSession);
  applyCloudSession(null, setSession);
  expect(log).not.toHaveBeenCalled();
  applyCloudSession({ ...session, accountId: 1 }, setSession);
  expect(setSession.mock.calls).toEqual([[session], [null], [null]]);
  expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  log.mockRestore();
});
