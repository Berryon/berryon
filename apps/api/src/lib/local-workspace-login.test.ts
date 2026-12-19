import { describe, expect, it } from "vitest";
import { isLocalWorkspaceLoginEnabled, isSameOriginLoopbackRequest } from "./local-workspace-login";

const headers = (values: Record<string, string>) => new Headers(values);

describe("local workspace login guard", () => {
  it.each([
    ["localhost:8080", "http://localhost:8080"],
    ["127.0.0.1:8080", "http://127.0.0.1:8080"],
    ["[::1]:8080", "http://[::1]:8080"],
  ])("accepts same-origin loopback requests for %s", (host, origin) => {
    expect(isSameOriginLoopbackRequest(headers({ host, origin }))).toBe(true);
  });

  it.each([
    ["rebound host", { host: "evil.example:8080", origin: "http://evil.example:8080" }],
    ["cross-site origin", { host: "localhost:8080", origin: "https://evil.example" }],
    ["other loopback port", { host: "localhost:8080", origin: "http://localhost:3000" }],
    ["missing origin", { host: "localhost:8080" }],
    ["lan address", { host: "192.168.1.20:8080", origin: "http://192.168.1.20:8080" }],
    ["malformed origin", { host: "localhost:8080", origin: "not a url" }],
  ])("rejects %s", (_label, values) => {
    expect(isSameOriginLoopbackRequest(headers(values))).toBe(false);
  });

  it("is enabled only for self-host mode with the explicit switch", () => {
    expect(
      isLocalWorkspaceLoginEnabled({ SELF_HOST_MODE: "true", SELF_HOST_LOCAL_LOGIN: "true" }),
    ).toBe(true);
    expect(
      isLocalWorkspaceLoginEnabled({ SELF_HOST_MODE: "1", SELF_HOST_LOCAL_LOGIN: "true" }),
    ).toBe(true);
    expect(
      isLocalWorkspaceLoginEnabled({ SELF_HOST_MODE: "true", SELF_HOST_LOCAL_LOGIN: "false" }),
    ).toBe(false);
    expect(isLocalWorkspaceLoginEnabled({ SELF_HOST_LOCAL_LOGIN: "true" })).toBe(false);
  });
});
