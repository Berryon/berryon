import { describe, expect, it } from "vitest";
import {
  createRecognizedPage,
  parseBrandKitSelection,
  prepareExtractionInput,
} from "./brand-kit-extraction";
import {
  assertBrandManualPdf,
  extractBrandKitFromPages,
  MAX_BRAND_MANUAL_BYTES,
} from "./brand-kit-pdf-parser";

function block(blockId: number, blockContent: string, blockLabel = "text") {
  return {
    block_id: blockId,
    block_label: blockLabel,
    block_content: blockContent,
    block_order: blockId,
  };
}

describe("brand kit extraction", () => {
  it("rejects non-PDF and oversized inputs before provider calls", () => {
    expect(() => assertBrandManualPdf(new TextEncoder().encode("not a PDF"))).toThrow(
      "Input is not a PDF",
    );
    expect(() => assertBrandManualPdf(new Uint8Array(MAX_BRAND_MANUAL_BYTES + 1))).toThrow(
      "PDF exceeds the 50 MiB provider limit",
    );
  });

  it("rejects oversized evidence blocks before provider calls", async () => {
    const oversizedEvidence = `${"0123456789abcdef".repeat(31_250)}0`;
    const page = createRecognizedPage(1, "tiny page text", {
      parsing_res_list: [block(1, oversizedEvidence)],
    });

    await expect(extractBrandKitFromPages([page], "en")).rejects.toThrow(
      "Recognized document is too large",
    );
  });

  it("resolves model selections through grounded candidate and evidence IDs", () => {
    const pages = [
      createRecognizedPage(1, "", {
        parsing_res_list: [
          block(1, '"Mallow" Brand Name'),
          block(2, "Primary brand color", "paragraph_title"),
          block(3, "Ink HEX #123456", "image"),
          block(4, "Supporting color", "paragraph_title"),
          block(5, "Orange RGB R: 255 G: 128 B: 0", "image"),
          block(6, "Broken RGB R354 G177 B142", "image"),
        ],
      }),
      createRecognizedPage(2, "", {
        parsing_res_list: [block(1, "Keep layouts airy."), block(2, "Never stretch the logo.")],
      }),
    ];
    const input = prepareExtractionInput(pages);

    expect(input.colorCandidates).toEqual([
      {
        id: "p1:b3:c1",
        evidenceId: "p1:b3",
        pageNumber: 1,
        hex: "#123456",
        rawValue: "HEX #123456",
      },
      {
        id: "p1:b5:c1",
        evidenceId: "p1:b5",
        pageNumber: 1,
        hex: "#FF8000",
        rawValue: "R: 255 G: 128 B: 0",
      },
    ]);

    expect(
      parseBrandKitSelection(
        {
          brandName: { value: "Mallow", evidenceId: "p1:b1" },
          primaryColors: [
            { candidateId: "p1:b3:c1", name: "Ink" },
            { candidateId: "invented-color", name: "" },
          ],
          supportingColors: [{ candidateId: "p1:b5:c1", name: "" }],
          preferredGuidelines: [
            { text: "保持版式留白。", evidenceIds: ["p2:b1"] },
            { text: "虚构规则。", evidenceIds: ["p9:b9"] },
          ],
          avoidGuidelines: [{ text: "不要拉伸 Logo。", evidenceIds: ["p2:b2"] }],
        },
        input,
        "zh-CN",
      ),
    ).toEqual({
      brandKit: {
        brandName: "Mallow",
        primaryColors: [{ hex: "#123456", name: "Ink" }],
        supportingColors: [{ hex: "#FF8000" }],
        guidelineText: "品牌方向：\n- 保持版式留白。\n\n避免：\n- 不要拉伸 Logo。",
      },
      warnings: ["Unknown color candidate: invented-color", "Unknown guideline evidence: p9:b9"],
    });
  });
});
