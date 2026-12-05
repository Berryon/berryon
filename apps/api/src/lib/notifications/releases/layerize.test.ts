import { describe, expect, it } from "vitest";
import { buildLayerizeReleaseCard } from "./layerize";

describe("layerize release card", () => {
  it("contains the launch message, both guide images, pricing notes, and CTA", () => {
    const card = buildLayerizeReleaseCard();
    const serialized = JSON.stringify(card);

    expect(card.schema).toBe("2.0");
    expect(serialized).toContain("新图层分离上线");
    expect(serialized).toContain("img_v3_0214j_f131fa86-4cd1-4c13-97ac-cf743c66913g");
    expect(serialized).toContain("img_v3_0214j_d1a57ec7-5e04-43c5-bd49-fc38e2d3adag");
    expect(serialized).toContain("首次成功拆分 0 算力");
    expect(serialized).toContain("只收实际生成的图层");
    expect(serialized).toContain("https://berryon.ai/seedream-5-pro-layerize");
  });
});
