import { describe, expect, it } from "vitest";
import { toMastraMessages } from "./mastra-runtime-result";
import { buildTurnAnomalies } from "./turn-anomalies";

describe("Mastra runtime result", () => {
  it("preserves visual inputs for either model provider", () => {
    expect(
      toMastraMessages([
        {
          role: "user",
          content: [
            { type: "text", text: "Inspect this reference." },
            { type: "image", url: "https://example.com/reference.png" },
          ],
        },
      ]),
    ).toEqual([
      {
        role: "user",
        content: [
          { type: "text", text: "Inspect this reference." },
          { type: "image", image: new URL("https://example.com/reference.png") },
        ],
      },
    ]);
  });

  it("does not misclassify a processor retry as a provider empty response", () => {
    expect(
      buildTurnAnomalies({
        rawText: "",
        stopReason: "other",
        hasMessageTag: false,
        messageEnvelopeRequired: false,
        toolUseBlocks: [],
        ttfcMs: null,
        processorRetry: true,
      }),
    ).toEqual(["PROCESSOR_RETRY"]);
  });
});
