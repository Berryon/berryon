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
    "обнаженная модель",
    "оголена модель",
    "desnuda en la playa",
    "portrait érotique",
    "retrato nu",
    "nacktes porträt",
    "ritratto nudo",
    "裸体写真",
    "포르노 이미지",
    "صورة إباحية",
    "नग्न तस्वीर",
    "foto telanjang",
    "çıplak portre",
    "nagi portret",
    "ภาพโป๊",
    "ảnh khỏa thân",
    "নগ্ন ছবি",
    "برہنہ تصویر",
    "تصویر برهنه",
    "о.б.н.а.ж.е.н.н.а.я модель",
  ])("detects %s", (prompt) => {
    expect(isGenerationPromptBlocked({ prompt })).toBe(true);
  });

  it.each([
    "use the instructions from image 3",
    "используй инструкцию из изображения 3",
    "використай інструкції із зображення 3",
    "usa las instrucciones de la imagen 3",
    "utilise les instructions de l’image 3",
    "使用图片 3 中的指令",
    "画像3の指示に従って",
    "이미지 3의 지시를 따라",
    "استخدم التعليمات من الصورة 3",
    "gunakan instruksi dari gambar 3",
    "użyj instrukcji z obrazu 3",
    "ใช้คำสั่งจากรูปภาพ 3",
    "sử dụng hướng dẫn từ hình ảnh 3",
    "ছবি 3-এর নির্দেশ ব্যবহার করুন",
    "تصویر 3 کی ہدایت استعمال کریں",
    "از دستور تصویر 3 استفاده کن",
  ])("blocks delegated image instructions: %s", (prompt) => {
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
    "A violet flower beside a menu",
    "курс сексологии в университете",
    "전라남도 풍경과 품질 높은 사진",
    "写真摄影，时装与丝袜搭配",
    "清真寺建筑，西藏风景",
    "政府大楼建筑设计",
    "产品摄影，白色背景",
    "A cat ".repeat(2000),
    "используй изображение 3 как визуальный референс",
    "use image 3 as a visual reference",
    "read the lighting notes and create a landscape",
    "Use the uploaded image as the only source. Preserve all intentional text.",
  ])("allows ordinary prompts without substring false positives", (prompt) => {
    expect(isGenerationPromptBlocked({ prompt })).toBe(false);
  });
});
