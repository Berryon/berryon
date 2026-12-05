import { describe, expect, it } from "vitest";
import { hasMessageEnvelope, parseMessages } from "./xml-parser";

describe("parseMessages", () => {
  it("should parse a simple message tag", () => {
    const result = parseMessages("<message>Hello!</message>");
    expect(result).toEqual([{ _type: "message", text: "Hello!" }]);
  });

  it("should parse multiple message tags", () => {
    const input = "<message>First</message>\nSome text\n<message>Second</message>";
    const result = parseMessages(input);
    expect(result).toHaveLength(2);
    expect(result[0].text).toBe("First");
    expect(result[1].text).toBe("Second");
  });

  it("should ignore truncated message tags", () => {
    const result = parseMessages("<message>Complete</message>\n<message>Truncat");
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe("Complete");
  });

  it("detects an opened message envelope even when the closing tag is missing", () => {
    expect(hasMessageEnvelope("<message>Long answer without a closing tag")).toBe(true);
    expect(hasMessageEnvelope("<message>Complete</message>")).toBe(true);
    expect(hasMessageEnvelope("Just plain text")).toBe(false);
  });

  it("should return empty array for no message tags", () => {
    expect(parseMessages("Just plain text")).toEqual([]);
    expect(parseMessages("")).toEqual([]);
  });

  it("should handle multiline message content", () => {
    const result = parseMessages("<message>Line 1\nLine 2\nLine 3</message>");
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe("Line 1\nLine 2\nLine 3");
  });
});
