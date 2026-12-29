import { describe, expect, it } from "vitest";
import {
  allowedNavigation,
  attachDesktopTokenHook,
  type DesktopRequest,
  isAllowedExternalUrl,
  isSameDesktopOrigin,
  isTrustedIpcSender,
  parseAiSource,
  validateDesktopSettingsPatch,
  type WebRequestSessionLike,
} from "./security";

describe("desktop security helpers", () => {
  it("allows only https and mailto external URLs", () => {
    expect(isAllowedExternalUrl("https://berryon.ai/docs")).toBe(true);
    expect(isAllowedExternalUrl("https://berryon.ai/app?tab=billing")).toBe(true);
    expect(isAllowedExternalUrl("https://berryon.ai/app?tab=usage")).toBe(true);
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
          details: DesktopRequest,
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

    const dispose = attachDesktopTokenHook(
      fakeSession,
      "http://127.0.0.1:43117",
      "tok-123",
      new Map([
        [1, "app"],
        [2, "preview"],
      ]),
    );
    expect(registered).not.toBeNull();

    let headers: Record<string, string> | undefined;
    registered!(
      {
        url: "http://127.0.0.1:43117/api/projects",
        webContentsId: 1,
        frame: { url: "http://127.0.0.1:43117/app" },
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

    const origin = "http://127.0.0.1:43117";
    const hasToken = (overrides: Partial<DesktopRequest>) => {
      let value: string | undefined;
      registered!(
        { url: `${origin}/api/events`, webContentsId: 1, requestHeaders: {}, ...overrides },
        (res) => {
          value = res.requestHeaders?.["X-Berryon-Desktop-Token"];
        },
      );
      return value === "tok-123";
    };
    expect(hasToken({ webContentsId: 99, resourceType: "mainFrame" })).toBe(false);
    expect(hasToken({ resourceType: "mainFrame", initiatorOrigin: "https://evil.test" })).toBe(
      false,
    );
    expect(hasToken({ frame: { url: "https://evil.test" } })).toBe(false);
    expect(hasToken({ resourceType: "mainFrame", frame: { url: "https://evil.test" } })).toBe(
      false,
    );
    expect(hasToken({})).toBe(false);
    expect(hasToken({ resourceType: "mainFrame", url: `${origin}/examples/` })).toBe(true);
    expect(hasToken({ frame: { url: `blob:${origin}/worker` } })).toBe(true);
    expect(hasToken({ initiatorOrigin: origin, resourceType: "xhr" })).toBe(true);
    expect(
      hasToken({ webContentsId: 2, url: `${origin}/media/a.mp4`, resourceType: "mainFrame" }),
    ).toBe(true);
    expect(hasToken({ webContentsId: 2, frame: { url: `${origin}/media/a.mp4` } })).toBe(false);
    expect(allowedNavigation("https://other.test", origin, "preview")).toBe(false);
    expect(allowedNavigation(`${origin}/app`, origin, undefined)).toBe(false);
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
    expect([null, "cloud", "byok"].map(parseAiSource)).toEqual([null, "cloud", "byok"]);
    expect(() => parseAiSource(undefined)).toThrow();
    expect(() => validateDesktopSettingsPatch({ proxyMode: "invalid" })).toThrow();
    expect(() => validateDesktopSettingsPatch({ customProxyUrl: "file:///etc/passwd" })).toThrow();
    expect(() => validateDesktopSettingsPatch({ allowLocalByokUrls: "yes" })).toThrow();
  });
});
