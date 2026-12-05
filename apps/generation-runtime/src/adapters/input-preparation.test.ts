import { expect, it } from "vitest";
import { prepareImageInput, requireDirectImageUrl } from "./input-preparation";

it("passes through a durable reference", () => {
  expect(prepareImageInput("https://img.berryon.ai/source.png")).toEqual({
    kind: "direct-url",
    url: "https://img.berryon.ai/source.png",
  });
});
it.each([
  "AAAA",
  "data:image/png;base64,AAAA",
  "blob:https://example.com/a",
  "http://example.com/a",
  "https://user:secret@example.com/a",
])("rejects unsupported media before supplier submission", (value) => {
  expect(() => requireDirectImageUrl(value)).toThrow("uploaded HTTPS resource URL");
});
