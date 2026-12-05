import { describe, expect, it } from "vitest";
import { buildSeedance25FlashReleaseCard } from "./seedance-2-5-flash";

describe("seedance 2.5 flash release card", () => {
  it("describes the 480p/720p tier, the list-price quotes, and the model page", () => {
    const card = buildSeedance25FlashReleaseCard();
    const serialized = JSON.stringify(card);

    expect(card.schema).toBe("2.0");
    expect(serialized).toContain("Seedance 2.5 Flash 上线");
    expect(serialized).toContain("没有 1080p");
    expect(serialized).toContain("44 积分");
    expect(serialized).toContain("96 积分");
    expect(serialized).toContain("尚未用 cost 核对");
    expect(serialized).toContain("https://berryon.ai/seedance-2-5-flash");
    expect(serialized).not.toContain("50%");
  });
});
