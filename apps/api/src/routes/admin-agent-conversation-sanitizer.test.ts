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
      inline: "prefix [REDACTED_DATA_URL] suffix",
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

  it("redacts sensitive query values in embedded URLs without swallowing prose punctuation", () => {
    expect(
      sanitizeAgentConversationValue(
        "provider failed fetching (https://cdn.example.com/a.png?token=plain-secret&size=large).",
      ),
    ).toBe(
      "provider failed fetching (https://cdn.example.com/a.png?token=%5BREDACTED%5D&size=large).",
    );
  });

  it("redacts multiple embedded URLs without corrupting JSON-like delimiters", () => {
    expect(
      sanitizeAgentConversationValue(
        '{"source":"https://cdn.example.com/a.png?X-Amz-Signature=first-secret&size=large","retry":"http://api.example.com/run?mode=fast&api_key=second-secret"}',
      ),
    ).toBe(
      '{"source":"https://cdn.example.com/a.png?X-Amz-Signature=%5BREDACTED%5D&size=large","retry":"http://api.example.com/run?mode=fast&api_key=%5BREDACTED%5D"}',
    );
  });
});
