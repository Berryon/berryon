import { describe, expect, it } from "vitest";
import {
  buildResponseLanguageCorrection,
  detectExplicitLanguageRequest,
  detectResponseLanguageMismatch,
  detectTextLanguage,
  formatResponseLanguageDirective,
  languageFromLocale,
  resolveAgentResponseLanguage,
  usesChineseCopy,
} from "./response-language";

describe("detectTextLanguage", () => {
  it.each([
    ["a cute puppy in the park", "en"],
    ["i want the nakeeedd womann dancing in the rain", "en"],
    ["Create a landing page for a cleaning product website", "en"],
    ["帮我做一张可爱的宠物海报", "zh"],
    ["把这个logo放大一点", "zh"],
    ["この写真をアニメ風にして", "ja"],
    ["이 사진을 만화처럼 바꿔줘", "ko"],
    ["Quiero un póster para mi cafetería", "es"],
    ["Je veux une affiche pour mon café", "fr"],
    ["Ich möchte ein Poster für mein Café", "de"],
    ["Сделай постер для кафе", "ru"],
  ])("detects %s as %s", (text, tag) => {
    expect(detectTextLanguage(text)?.tag).toBe(tag);
  });

  it("ignores quoted copy and URLs when reading the instruction language", () => {
    expect(detectTextLanguage('Make the poster say "新年快乐" in red')?.tag).toBe("en");
    expect(detectTextLanguage("Use the style from https://example.com/中文")?.tag).toBe("en");
    expect(detectTextLanguage("海报上写 “Happy New Year”")?.tag).toBe("zh");
  });

  it("keeps a Chinese request Chinese when it mentions English terms", () => {
    expect(detectTextLanguage("把这个 logo 的 background 换成白色")?.tag).toBe("zh");
  });

  it("returns null when the text carries no language signal", () => {
    expect(detectTextLanguage("")).toBeNull();
    expect(detectTextLanguage("1")).toBeNull();
    expect(detectTextLanguage("👍 123")).toBeNull();
  });

  it("returns the script only for Latin text without function words", () => {
    expect(detectTextLanguage("Nude women")).toMatchObject({ tag: "und-Latn", name: null });
  });
});

describe("detectExplicitLanguageRequest", () => {
  it.each([
    ["Please reply in English from now on", "en"],
    ["can you answer in Spanish?", "es"],
    ["switch to English", "en"],
    ["English please", "en"],
    ["请用英文回答", "en"],
    ["以后用中文和我交流", "zh"],
    ["你说中文", "zh"],
  ])("reads %s as %s", (text, tag) => {
    expect(detectExplicitLanguageRequest(text)?.tag).toBe(tag);
  });

  it("does not treat content-language requests as response-language requests", () => {
    expect(detectExplicitLanguageRequest("用英文写一句 slogan")).toBeNull();
    expect(detectExplicitLanguageRequest("Write a slogan in Spanish")).toBeNull();
    expect(detectExplicitLanguageRequest("小说中文版封面")).toBeNull();
  });
});

describe("resolveAgentResponseLanguage", () => {
  it("answers an English message in English even after a Chinese assistant reply", () => {
    expect(
      resolveAgentResponseLanguage({
        currentText: "a cute puppy in the park",
        priorUserTexts: ["a naked woman dancing in the rain"],
        uiLocale: "zh-CN",
      }),
    ).toMatchObject({ tag: "en", source: "current" });
  });

  it("uses the UI locale for an image-only or skill-only message", () => {
    expect(resolveAgentResponseLanguage({ currentText: "", uiLocale: "en-US" })).toMatchObject({
      tag: "en",
      source: "ui",
    });
    expect(resolveAgentResponseLanguage({ currentText: "", uiLocale: "zh-CN" }).tag).toBe("zh");
  });

  it("prefers the latest user language over the UI locale for terse replies", () => {
    const prior = ["帮我做一张海报"];
    expect(resolveAgentResponseLanguage({ currentText: "1", priorUserTexts: prior }).tag).toBe(
      "zh",
    );
    expect(
      resolveAgentResponseLanguage({ currentText: "ok", priorUserTexts: prior, uiLocale: "en" })
        .tag,
    ).toBe("zh");
  });

  it("keeps an explicit language request sticky across later turns", () => {
    expect(
      resolveAgentResponseLanguage({
        currentText: "再来一张",
        priorUserTexts: ["请用英文回答", "做一张海报"],
      }),
    ).toMatchObject({ tag: "en", source: "explicit" });
    expect(
      resolveAgentResponseLanguage({
        currentText: "switch to Chinese",
        priorUserTexts: ["请用英文回答"],
      }).tag,
    ).toBe("zh");
  });

  it("falls back to English when nothing carries a language", () => {
    expect(resolveAgentResponseLanguage({ currentText: "" })).toMatchObject({
      tag: "en",
      source: "default",
    });
  });

  it("does not let a Chinese UI turn longer unclear Latin text into Chinese", () => {
    expect(
      resolveAgentResponseLanguage({ currentText: "Nude women dancing rain", uiLocale: "zh-CN" })
        .tag,
    ).toBe("und-Latn");
  });
});

describe("directives and copy", () => {
  it("names the language in the per-turn directive", () => {
    expect(
      formatResponseLanguageDirective(
        resolveAgentResponseLanguage({ currentText: "hi there, make a logo" }),
      ),
    ).toContain("Response language: English");
    expect(
      formatResponseLanguageDirective({ tag: "und-Latn", name: null, source: "current" }),
    ).toContain("Do not answer in Chinese");
  });

  it("selects Chinese fixed copy only for a Chinese response language", () => {
    expect(usesChineseCopy({ responseLanguage: languageFromLocale("zh-CN")! })).toBe(true);
    expect(usesChineseCopy({ responseLanguage: languageFromLocale("en")! })).toBe(false);
    expect(usesChineseCopy({ text: 'Make it say "你好"' })).toBe(false);
    expect(usesChineseCopy({ text: "做一张海报" })).toBe(true);
  });
});

describe("detectResponseLanguageMismatch", () => {
  const english = languageFromLocale("en")!;

  it("flags the production regression", () => {
    expect(
      detectResponseLanguageMismatch(
        "<message>可爱的宠物肖像，我来做——3:2 横构图，下午晚些时候的低角度阳光，一只乱毛的幼犬在草地上。</message>",
        english,
      ),
    ).toBe(true);
    expect(buildResponseLanguageCorrection(english)).toContain("English");
  });

  it("allows English replies that quote Chinese copy or name a skill", () => {
    expect(
      detectResponseLanguageMismatch(
        '<message>I\'ll set the headline to "新年快乐，万事如意" in bold red brush lettering.</message>',
        english,
      ),
    ).toBe(false);
    expect(
      detectResponseLanguageMismatch(
        "<message>Splitting layers (拆分图层) now.</message>",
        english,
      ),
    ).toBe(false);
  });

  it("never flags Chinese or Japanese conversations", () => {
    expect(detectResponseLanguageMismatch("我来做这张图。", languageFromLocale("zh")!)).toBe(false);
    expect(detectResponseLanguageMismatch("この画像を作ります。", languageFromLocale("ja")!)).toBe(
      false,
    );
  });
});
