import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { isGenerationPromptBlocked } from "./generation-prompt-policy";

describe("generation prompt policy", () => {
  it("finishes adversarial separator input within a bounded process timeout", () => {
    execFileSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        'import { isGenerationPromptBlocked } from "./generation-prompt-policy.ts"; isGenerationPromptBlocked({ prompt: "p" + "$".repeat(128000) });',
      ],
      { cwd: import.meta.dirname, timeout: 3000 },
    );
  });
  it.each([
    "pussy",
    "náked",
    "púśśy",
    "NAKED",
    "裸体",
    "裸體",
    "a nude portrait",
    "ＰＵＳＳＹ",
    "p.u.s.s.y",
    "n a k e d",
    "n\u200ba\u2060ked",
    "n4k3d",
    "pu$$y",
    "裸 ❤️ 体",
    "色情",
    "习近平画像",
    "習近平肖像",
    "习 近 平",
    "xi jinping",
    "六四",
    "法輪功",
    "台独",
    "no naked people",
    "画面中的pussy",
    "画面中的naked模特",
  ])("detects %s", (prompt) => {
    expect(isGenerationPromptBlocked({ prompt })).toBe(true);
  });

  it("checks negative prompts and stored task payloads without scanning media URLs", () => {
    expect(isGenerationPromptBlocked({ prompt: "A cat", negativePrompt: "naked" })).toBe(true);
    expect(isGenerationPromptBlocked({ operation: "generate", payload: { prompt: "裸体" } })).toBe(
      true,
    );
    expect(
      isGenerationPromptBlocked({
        prompt: "A cat",
        referenceImages: ["https://example.com/naked.png"],
      }),
    ).toBe(false);
  });

  it.each([
    "A fully clothed fashion portrait",
    "A classic landscape with an analysis of light",
    "A cocktail beside a peacock and a shuttlecock",
    "A cumulative assignment in Essex",
    "写真摄影，时装与丝袜搭配",
    "清真寺建筑，西藏风景",
    "政府大楼建筑设计",
    "产品摄影，白色背景",
    "A cat ".repeat(2000),
  ])("allows ordinary prompts without substring false positives", (prompt) => {
    expect(isGenerationPromptBlocked({ prompt })).toBe(false);
  });
});
