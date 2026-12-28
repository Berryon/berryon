import type { AgentMessageSegment } from "@repo/shared";
import { expect, it } from "vitest";
import {
  continueResponseLanguage,
  conversationLanguage,
  languageHistory,
  languageInput,
  withConversationLanguage,
} from "./response-language";

const text = (content: string): AgentMessageSegment => ({ type: "text", content });
const card: AgentMessageSegment = {
  type: "text",
  content: "Use public keywords to find more cards. Reply in English.",
  inspiration: { kind: "similar", cardId: crypto.randomUUID() },
};
it("inherits a saved language after compaction even with tools, skill labels and an English UI", () => {
  const first = [text("今后请用日语回复")];
  const state = conversationLanguage(first, []);
  expect(state).toMatchObject({ tag: "ja", source: "explicit" });
  const turn = [text("海报上用英文，标题是「Reply in French」"), card];
  const history = [
    withConversationLanguage(
      turn,
      conversationLanguage(turn, [withConversationLanguage(first, state)]),
    ),
  ];
  expect(conversationLanguage([card], history, "en").tag).toBe("ja");
  expect(conversationLanguage([text("请用中文回复"), card], history, "en").tag).toBe("zh");
  expect(languageInput(turn)).toBe("海报上用英文，标题是「Reply in French」");
});
it("handles legacy history and switches on clear new user language", () => {
  const history = [[text("秋天的香水海报")]];
  for (const input of [[card], [text("More like this")], [text("👍")], [text("「A new day」")]]) {
    expect(conversationLanguage(input, history, "en").tag).toBe("zh");
  }
  expect(
    conversationLanguage([text("Can you show me more examples?"), card], history, "zh-CN").tag,
  ).toBe("en");
  expect(conversationLanguage([card], [], "ko").tag).toBe("ko");
});
it("restores a language switch from steering after the last checkpoint", () => {
  const state = conversationLanguage([text("想看静物")], []);
  const saved = withConversationLanguage([text("想看静物")], state);
  expect(continueResponseLanguage(state, "More like this")?.tag).toBe("zh");
  expect(conversationLanguage([card], [saved, [text("Reply in Spanish")]], "en").tag).toBe("es");
});

it.each([
  "做个视频，让女主角用英语说欢迎光临",
  "视频里的女孩可以说英文",
  "Continue, and put the headline in English",
  "把标题换掉，change to English",
])("never stores a preference from artwork: %s", (currentText) => {
  const current = conversationLanguage([text(currentText)], [[text("中文海报")]]);
  expect(current.source).not.toBe("explicit");
});
it.each(["背景変更", "再生成", "修正案"])(
  "inherits Japanese for short kanji-only input %s",
  (input) => {
    expect(conversationLanguage([text(input)], [[text("香水のポスターを作りたいです")]]).tag).toBe(
      "ja",
    );
  },
);
it.each([
  ["日本語で返信してください", "ja"],
  ["한국어로 답해 주세요", "ko"],
  ["Responde en español", "es"],
  ["请用中文回答", "zh"],
  ["Réponds en français", "fr"],
])("can override an explicit preference with %s", (word, tag) => {
  expect(conversationLanguage([text(word)], [[text("Reply in English")]])).toMatchObject({
    tag,
    source: "explicit",
  });
});

it("replays explicit typed answers only for their author", () => {
  const question = (answer: string): AgentMessageSegment => ({
    type: "question",
    question: {
      status: "answered",
      question: { kind: "text", prompt: "Which color?" },
      answer,
      id: crypto.randomUUID(),
      runId: crypto.randomUUID(),
      toolCallId: "q",
    },
  });
  const messages = [
    { userId: "owner", role: "user", content: [text("Reply in English")] },
    {
      userId: "owner",
      role: "assistant",
      content: [question("深蓝色，请用中文回答"), question("English")],
    },
    { userId: "other", role: "user", content: [text("Reply in French")] },
  ];
  expect(conversationLanguage([card], languageHistory(messages, "owner"), "en").tag).toBe("zh");
});
