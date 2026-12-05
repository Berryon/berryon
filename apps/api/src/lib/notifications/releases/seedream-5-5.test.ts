import { describe, expect, it } from "vitest";
import { buildSeedream55ReleaseCard } from "./seedream-5-5";

describe("seedream 5.5 release card", () => {
  it("contains the launch message, credit bands, limit note, and CTA", () => {
    const card = buildSeedream55ReleaseCard();
    const serialized = JSON.stringify(card);

    expect(card.schema).toBe("2.0");
    expect(serialized).toContain("Seedream 5.5 上线");
    expect(serialized).toContain("多轮改图更稳");
    expect(serialized).toContain("1K 4 / 2K 6 算力");
    expect(serialized).toContain("最多 10 张参考图");
    expect(serialized).toContain("透明底和图层拆分暂未开放");
    expect(serialized).toContain("https://berryon.ai/seedream-5-5");
  });
});
