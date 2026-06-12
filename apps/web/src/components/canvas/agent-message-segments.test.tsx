import assert from "node:assert/strict";
import test from "node:test";
import {
  type AgentMessageSegment,
  agentDisplayMessageFixtures,
  agentDisplaySunscreenFixtureUrl,
} from "@repo/shared";
import { createInstance } from "i18next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { canvas as canvasEn } from "../../locales/en/canvas";
import { MessageBubble } from "./agent-message-bubble";

async function renderAssistantMessage(segments: AgentMessageSegment[]): Promise<string> {
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({
    lng: "en",
    fallbackLng: "en",
    ns: ["canvas"],
    defaultNS: "canvas",
    resources: {
      en: {
        canvas: canvasEn,
      },
    },
    interpolation: {
      escapeValue: false,
    },
  });

  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(MessageBubble, {
        message: {
          id: "message-fixture",
          role: "assistant",
          segments,
          timestamp: Date.parse("2026-06-01T04:00:00.000Z"),
        },
      }),
    ),
  );
}

test("assistant message renders queued generation task inside the message bubble", async () => {
  const html = await renderAssistantMessage(agentDisplayMessageFixtures.imageGenerationQueued);

  assert.match(html, /I会先生成|我会先生成|Image generation/);
  assert.match(html, /Queued/);
  assert.match(html, /Premium sunscreen bottle on a sunlit beach/);
});

test("assistant message renders generated image result inside the same message bubble", async () => {
  const html = await renderAssistantMessage(agentDisplayMessageFixtures.imageGenerationSucceeded);

  assert.match(html, /Image generation/);
  assert.match(html, /Done/);
  assert.match(html, /data:image\/svg\+xml,/);
  assert.doesNotMatch(html, /Generated image/);
});

test("assistant message hides stale pending text after generation is resolved", async () => {
  const html = await renderAssistantMessage([
    {
      type: "generation_task",
      taskId: "66666666-6666-4666-8666-666666666666",
      mediaType: "image",
      status: "succeeded",
      prompt: "Breathtaking Xinjiang landscape",
      results: [
        {
          mediaId: "77777777-7777-4777-8777-777777777777",
          url: agentDisplaySunscreenFixtureUrl,
          mediaType: "image",
        },
      ],
    },
    {
      type: "text",
      content: "图片正在生成中，请稍等片刻。",
    },
  ]);

  assert.match(html, /Image generation/);
  assert.match(html, /Done/);
  assert.match(html, /data:image\/svg\+xml,/);
  assert.doesNotMatch(html, /图片正在生成中/);
});

test("assistant message renders generation failure state inside the message bubble", async () => {
  const html = await renderAssistantMessage(agentDisplayMessageFixtures.generationFailed);

  assert.match(html, /Image generation/);
  assert.match(html, /Failed/);
  assert.match(html, /生成服务暂时不可用，请稍后重试。/);
});

test("assistant message renders generation submission errors inside the message bubble", async () => {
  const html = await renderAssistantMessage(agentDisplayMessageFixtures.generationSubmissionError);

  assert.match(html, /生成图片/);
  assert.match(html, /generation queue unavailable/);
  assert.match(html, /Retry/);
});
