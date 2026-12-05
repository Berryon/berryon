import { describe, expect, it } from "vitest";
import { sanitizeAgentConversationValue } from "./admin-agent-conversation-sanitizer";

describe("sanitizeAgentConversationValue", () => {
  it("redacts normalized secret keys, signed URL parameters, and data URLs recursively", () => {
    const result = sanitizeAgentConversationValue({
      "x-api-key": "lower-header-secret",
      "X-API-Key": "upper-header-secret",
      nested: {
        authorization: "Bearer nested-secret",
        input_tokens: 9,
        signedUrl: "https://blob.example.com/item?size=large&X-Amz-Signature=url-secret",
      },
      inline: "prefix data:image/png;base64,data-secret suffix",
    });

    expect(result).toMatchObject({
      "x-api-key": "[REDACTED]",
      "X-API-Key": "[REDACTED]",
      nested: {
        authorization: "[REDACTED]",
        input_tokens: 9,
      },
      inline: "prefix [REDACTED_DATA_URL]",
    });
    expect(JSON.stringify(result)).not.toMatch(
      /lower-header-secret|upper-header-secret|nested-secret|url-secret|data-secret/,
    );
    expect((result as { nested: { signedUrl: string } }).nested.signedUrl).toContain("size=large");
  });

  it("keeps malformed URL text while redacting an embedded data URL", () => {
    expect(
      sanitizeAgentConversationValue("http:// bad data:image/png;base64,malformed-data-secret"),
    ).toBe("http:// bad [REDACTED_DATA_URL]");
  });

  it("redacts sensitive query values at deterministic query boundaries", () => {
    expect(
      sanitizeAgentConversationValue(
        "provider failed fetching (https://cdn.example.com/a.png?token=plain-secret&size=large).",
      ),
    ).toBe("provider failed fetching (https://cdn.example.com/a.png?token=[REDACTED]&size=large).");
  });

  it("fails closed across JSON-like punctuation after sensitive values", () => {
    expect(
      sanitizeAgentConversationValue(
        '{"source":"https://cdn.example.com/a.png?X-Amz-Signature=first-secret&size=large","retry":"http://api.example.com/run?mode=fast&api_key=second-secret"}',
      ),
    ).toBe(
      '{"source":"https://cdn.example.com/a.png?X-Amz-Signature=[REDACTED]&size=large","retry":"http://api.example.com/run?mode=fast&api_key=[REDACTED]',
    );
  });

  it("sanitizes comma- and semicolon-separated URLs independently in either order", () => {
    expect(
      sanitizeAgentConversationValue(
        "https://first.example/a?token=first-secret,https://second.example/b?mode=safe",
      ),
    ).toBe("https://first.example/a?token=[REDACTED]");
    expect(
      sanitizeAgentConversationValue(
        "https://first.example/a?mode=safe;https://second.example/b?signature=second-secret",
      ),
    ).toBe("https://first.example/a?mode=safe;https://second.example/b?signature=[REDACTED]");
  });

  it("fails closed for sensitive query-like values in malformed embedded URLs", () => {
    expect(
      sanitizeAgentConversationValue(
        "provider failed https://[::1?token=malformed-secret&size=large before retry",
      ),
    ).toBe("provider failed https://[::1?token=[REDACTED]&size=large before retry");
  });

  it("discards punctuation and prose following an embedded data URL", () => {
    expect(
      sanitizeAgentConversationValue(
        "provider failed (data:image/png;base64,embedded-data-secret).",
      ),
    ).toBe("provider failed ([REDACTED_DATA_URL]");
  });

  it("redacts sensitive pairs across nested and pipe-separated URL boundaries", () => {
    expect(
      sanitizeAgentConversationValue(
        "(https://a.example/?mode=safe),(https://b.example/?token=nested-secret)",
      ),
    ).toBe("(https://a.example/?mode=safe),(https://b.example/?token=[REDACTED]");
    expect(
      sanitizeAgentConversationValue(
        "https://a.example/?mode=safe|https://b.example/?token=pipe-secret",
      ),
    ).toBe("https://a.example/?mode=safe|https://b.example/?token=[REDACTED]");
  });

  it("discards a following URL inside a sensitive value", () => {
    expect(
      sanitizeAgentConversationValue(
        "(https://a.example/?token=first-secret),https://b.example/?mode=safe",
      ),
    ).toBe("(https://a.example/?token=[REDACTED]");
    expect(
      sanitizeAgentConversationValue(
        "https://a.example/?token=first-secret^https://b.example/?mode=safe",
      ),
    ).toBe("https://a.example/?token=[REDACTED]");
  });

  it("decodes malformed query keys before applying the sensitive-key policy", () => {
    expect(
      sanitizeAgentConversationValue(
        "provider failed https://[::1?%74oken=encoded-secret before retry",
      ),
    ).toBe("provider failed https://[::1?%74oken=[REDACTED]");
  });

  it("discards nested punctuation following an embedded data URL", () => {
    expect(sanitizeAgentConversationValue("[(data:image/png;base64,nested-secret)].")).toBe(
      "[([REDACTED_DATA_URL]",
    );
  });

  it("is idempotent after redacting a sensitive query value", () => {
    const sanitized = sanitizeAgentConversationValue("https://a.example/?token=secret");

    expect(sanitizeAgentConversationValue(sanitized)).toBe(sanitized);
  });

  it("is idempotent when a redacted value precedes another URL", () => {
    const sanitized = sanitizeAgentConversationValue(
      "https://a.example/?token=secret|https://b.example/?mode=safe",
    );

    expect(sanitized).toBe("https://a.example/?token=[REDACTED]");
    expect(sanitizeAgentConversationValue(sanitized)).toBe(sanitized);
  });

  it.each(["-", "_", ".", "/", "+", "|", ",", ";"])(
    "discards a following URL after the %s separator",
    (separator) => {
      expect(
        sanitizeAgentConversationValue(
          `https://a.example/?token=secret${separator}https://b.example/?mode=safe`,
        ),
      ).toBe("https://a.example/?token=[REDACTED]");
    },
  );

  it.each([
    ["ordinary prefix", "prefixhttps://secret.example/path"],
    ["fake marker", "[REDACTED]https://secret.example/path"],
  ])("does not preserve URLs inside %s sensitive values", (_label, queryValue) => {
    const sanitized = sanitizeAgentConversationValue(`https://a.example/?password=${queryValue}`);

    expect(sanitized).toBe("https://a.example/?password=[REDACTED]");
    expect(sanitized).not.toContain("secret.example");
    expect(sanitizeAgentConversationValue(sanitized)).toBe(sanitized);
  });

  it("treats a question mark as the start of a new query key", () => {
    expect(
      sanitizeAgentConversationValue("https://a.example/?ignored?password=nested-secret"),
    ).toBe("https://a.example/?ignored?password=[REDACTED]");
  });

  it.each(["....", ";:!", "[REDACTED]evil"])(
    "redacts the complete sensitive value %s without trusting its contents",
    (queryValue) => {
      expect(sanitizeAgentConversationValue(`https://a.example/?token=${queryValue}`)).toBe(
        "https://a.example/?token=[REDACTED]",
      );
    },
  );

  it.each([
    ["quoted", '"quoted-secret"'],
    ["leading space", " leading-space-secret"],
    ["angle brackets", "<angle-secret>"],
    ["backticks", "`backtick-secret`"],
  ])("fails closed for %s sensitive values", (_label, queryValue) => {
    const sanitized = sanitizeAgentConversationValue(`https://a.example/?token=${queryValue}`);

    expect(sanitized).toBe("https://a.example/?token=[REDACTED]");
    expect(sanitized).not.toContain("secret");
    expect(sanitizeAgentConversationValue(sanitized)).toBe(sanitized);
  });

  it("fails closed for multiline data URL payloads", () => {
    expect(
      sanitizeAgentConversationValue(
        "provider data:text/plain;base64,first-line\nsecond-line-secret\nafter-payload",
      ),
    ).toBe("provider [REDACTED_DATA_URL]");
  });

  it("fails closed for data URLs with quoted MIME parameters", () => {
    const sanitized = sanitizeAgentConversationValue(
      'provider data:text/plain;charset="utf-8",quoted-header-secret trailing prose',
    );

    expect(sanitized).toBe("provider [REDACTED_DATA_URL]");
    expect(sanitized).not.toContain("secret");
    expect(sanitizeAgentConversationValue(sanitized)).toBe(sanitized);
  });

  it("fails closed for any plain data marker", () => {
    const sanitized = sanitizeAgentConversationValue("provider DATA: unstructured-secret");

    expect(sanitized).toBe("provider [REDACTED_DATA_URL]");
    expect(sanitized).not.toContain("secret");
    expect(sanitizeAgentConversationValue(sanitized)).toBe(sanitized);
  });

  it("redacts long delimiter-only values in linear time", () => {
    const input = `https://a.example/?token=${")".repeat(30_000)}`;
    const startedAt = Date.now();

    expect(sanitizeAgentConversationValue(input)).toBe("https://a.example/?token=[REDACTED]");
    expect(Date.now() - startedAt).toBeLessThan(1_000);
  });

  it("scans one hundred thousand question marks in linear time", () => {
    const prefix = "?".repeat(100_000);
    const startedAt = Date.now();

    expect(sanitizeAgentConversationValue(`${prefix}password=secret`)).toBe(
      `${prefix}password=[REDACTED]`,
    );
    expect(Date.now() - startedAt).toBeLessThan(1_000);
  });

  it("redacts many sensitive pairs without rescanning remainders", () => {
    const pairs = Array.from({ length: 10_000 }, (_, index) => `password=secret-${index}`);
    const expectedPairs = Array.from({ length: 10_000 }, () => "password=[REDACTED]");
    const startedAt = Date.now();

    expect(sanitizeAgentConversationValue(`https://a.example/?${pairs.join("&")}`)).toBe(
      `https://a.example/?${expectedPairs.join("&")}`,
    );
    expect(Date.now() - startedAt).toBeLessThan(1_000);
  });
});
