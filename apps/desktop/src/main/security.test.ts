import { describe, expect, it } from "vitest";
import {
  attachDesktopTokenHook,
  isAllowedExternalUrl,
  isSameDesktopOrigin,
  isTrustedIpcSender,
  validateDesktopSettingsPatch,
  type WebRequestSessionLike,
} from "./security";

describe("desktop security helpers", () => {
  it("allows only https and mailto external URLs", () => {
    expect(isAllowedExternalUrl("https://berryon.ai/docs")).toBe(true);
    expect(isAllowedExternalUrl("mailto:support@berryon.ai")).toBe(true);
    expect(isAllowedExternalUrl("http://127.0.0.1:43117")).toBe(false);
    expect(isAllowedExternalUrl("file:///etc/passwd")).toBe(false);
    expect(isAllowedExternalUrl("javascript:alert(1)")).toBe(false);
  });

  it("matches exact desktop origin including port", () => {
    expect(
      isSameDesktopOrigin("http://127.0.0.1:43117/api/projects", "http://127.0.0.1:43117"),
    ).toBe(true);
    expect(
      isSameDesktopOrigin("http://127.0.0.1:9999/api/projects", "http://127.0.0.1:43117"),
    ).toBe(false);
    expect(isSameDesktopOrigin("https://evil.example.com/", "http://127.0.0.1:43117")).toBe(false);
  });

  it("attaches desktop token only for matching origin and revokes cleanly", () => {
    let registered:
      | ((
          details: { url: string; requestHeaders: Record<string, string> },
          callback: (response: { requestHeaders?: Record<string, string> }) => void,
        ) => void)
      | null = null;

    const fakeSession: WebRequestSessionLike = {
      webRequest: {
        onBeforeSendHeaders(filterOrListener: { urls: string[] } | null, listener?: unknown) {
          if (filterOrListener === null) {
            registered = null;
          } else {
            registered = listener as typeof registered;
          }
        },
      },
    };

    const dispose = attachDesktopTokenHook(fakeSession, "http://127.0.0.1:43117", "tok-123");
    expect(registered).not.toBeNull();

    let headers: Record<string, string> | undefined;
    registered!(
      {
        url: "http://127.0.0.1:43117/api/projects",
        requestHeaders: { Accept: "application/json" },
      },
      (res) => {
        headers = res.requestHeaders;
      },
    );
    expect(headers?.["X-Berryon-Desktop-Token"]).toBe("tok-123");

    let otherHeaders: Record<string, string> | undefined;
    registered!({ url: "https://api.openai.com/v1/models", requestHeaders: {} }, (res) => {
      otherHeaders = res.requestHeaders;
    });
    expect(otherHeaders?.["X-Berryon-Desktop-Token"]).toBeUndefined();

    dispose();
    expect(registered).toBeNull();
  });

  it("validates IPC sender identity, top-level frame, origin, and settings patch schema", () => {
    expect(
      isTrustedIpcSender(
        {
          sender: { id: 10 },
          senderFrame: { url: "http://127.0.0.1:43117/app", parent: null },
        },
        10,
        "http://127.0.0.1:43117",
      ),
    ).toBe(true);
    expect(
      isTrustedIpcSender(
        {
          sender: { id: 10 },
          senderFrame: { url: "http://127.0.0.1:43117/app", parent: {} },
        },
        10,
        "http://127.0.0.1:43117",
      ),
    ).toBe(false);
    expect(
      isTrustedIpcSender(
        {
          sender: { id: 11 },
          senderFrame: { url: "http://127.0.0.1:43117/app", parent: null },
        },
        10,
        "http://127.0.0.1:43117",
      ),
    ).toBe(false);
    expect(
      isTrustedIpcSender(
        {
          sender: { id: 10 },
          senderFrame: { url: "https://evil.example/", parent: null },
        },
        10,
        "http://127.0.0.1:43117",
      ),
    ).toBe(false);

    expect(
      validateDesktopSettingsPatch({
        allowLocalByokUrls: true,
        proxyMode: "custom",
        customProxyUrl: "http://127.0.0.1:7890",
      }),
    ).toEqual({
      allowLocalByokUrls: true,
      proxyMode: "custom",
      customProxyUrl: "http://127.0.0.1:7890",
    });
    expect(() => validateDesktopSettingsPatch({ proxyMode: "invalid" })).toThrow();
    expect(() => validateDesktopSettingsPatch({ customProxyUrl: "file:///etc/passwd" })).toThrow();
    expect(() => validateDesktopSettingsPatch({ allowLocalByokUrls: "yes" })).toThrow();
  });
});
