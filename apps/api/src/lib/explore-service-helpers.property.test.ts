import fc from "fast-check";
import { expect, it } from "vitest";
import { sanitizePublicRequestPayload } from "./explore-service-helpers";

const SECRET = "private-reference";
const link = fc
  .constantFrom("https://img.berryon.ai/", "asset://", "data:image/png;base64,", "blob:https://x/")
  .map((prefix) => `${prefix}${SECRET}`);
const field = fc.oneof(
  fc.constantFrom("referenceVideos", "referenceAudios", "referenceAssets", "preparedInputUrls"),
  fc.stringMatching(/^[a-z][A-Za-z]{2,12}$/).filter((key) => !/prompt$/i.test(key)),
);
const { payload } = fc.letrec((tie) => ({
  value: fc.oneof(
    { maxDepth: 4 },
    link,
    fc.integer(),
    fc.array(tie("value"), { maxLength: 3 }),
    tie("payload"),
  ),
  payload: fc.dictionary(field, tie("value"), { maxKeys: 4 }),
}));

it("returns no reference link from any payload shape when references are hidden", () => {
  fc.assert(
    fc.property(payload, fc.string(), (value, prompt) => {
      const result = sanitizePublicRequestPayload({ ...(value as object), prompt }, false);
      expect(JSON.stringify({ ...result, prompt: undefined })).not.toContain(SECRET);
      expect(result).toMatchObject({ prompt });
    }),
  );
});
