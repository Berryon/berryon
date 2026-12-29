import { expect, it } from "vitest";
import { buildTtsFalInput } from "./tts-generation";

it("selects language hints without forcing English on multilingual scripts", () => {
  const minimax = (text: string) =>
    buildTtsFalInput({ model: "minimax-speech-2.8", text, voiceId: "Wise_Woman", speed: 1 });
  expect(minimax("欢迎来到 Berryon 2026")).toMatchObject({ language_boost: "Chinese" });
  expect(minimax("你好").voice_setting).not.toHaveProperty("english_normalization");
  expect(minimax("Hello, it's 2026!")).toMatchObject({
    language_boost: "auto",
    voice_setting: { english_normalization: true },
  });
  expect(minimax("今日は晴れです")).toMatchObject({ language_boost: "auto" });
  expect(minimax("Привет").voice_setting).not.toHaveProperty("english_normalization");
  const eleven = (text: string) =>
    buildTtsFalInput({ model: "elevenlabs-v4", text, voiceId: "Rachel", speed: 1 });
  expect(eleven("今天").language_code).toBe("zh");
  expect(eleven("Hello")).not.toHaveProperty("language_code");
});
