import assert from "node:assert/strict";
import test from "node:test";
import {
  type AgentMessageSegment,
  agentDisplayMessageFixtures,
  agentMessageSegmentSchema,
} from "@repo/shared";
import { createInstance } from "i18next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import type { ChatMessageMode } from "@/stores/agent-store-types";
import { canvas as canvasEn } from "../../locales/en/canvas";
import { canvas as canvasZh } from "../../locales/zh-CN/canvas";
import { MessageBubble } from "./agent-message-bubble";

async function renderMessage(
  role: "user" | "assistant",
  segments: AgentMessageSegment[],
  mode: ChatMessageMode = "agent",
  onRetry?: () => void,
  isWorking = false,
  language = "en",
): Promise<string> {
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({
    lng: language,
    fallbackLng: "en",
    ns: ["canvas"],
    defaultNS: "canvas",
    resources: {
      en: {
        canvas: canvasEn,
      },
      "zh-CN": { canvas: canvasZh },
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
          role,
          mode,
          segments,
          timestamp: Date.parse("2026-06-01T04:00:00.000Z"),
        },
        onRetry,
        isWorking,
      }),
    ),
  );
}

function renderAssistantMessage(
  segments: AgentMessageSegment[],
  isWorking = false,
  onRetry?: () => void,
  language = "en",
): Promise<string> {
  return renderMessage("assistant", segments, "agent", onRetry, isWorking, language);
}

function renderUserMessage(segments: AgentMessageSegment[]): Promise<string> {
  return renderMessage("user", segments);
}

test("only the working assistant message animates its role icon", async () => {
  const segments: AgentMessageSegment[] = [{ type: "text", content: "Image update" }];
  const historical = await renderAssistantMessage(segments);
  const active = await renderAssistantMessage(segments, true);
  assert.match(historical, /data-agent-state="idle"/);
  assert.match(active, /data-agent-state="working"/);
});

test("search sources live inside the expandable process step without embedding third-party media", async () => {
  const html = await renderAssistantMessage(
    [
      {
        type: "action",
        action: {
          type: "web_search",
          label: "Search",
          labelKey: "canvas.agent.tools.webSearch",
          toolCallId: "search-1",
          status: "success",
          webSearch: {
            sources: [{ title: "<script>example</script>", url: "https://example.com/design" }],
            retrievedAt: "2026-09-16T00:00:00.000Z",
          },
        },
      },
      { type: "text", content: "![Unlicensed image](https://example.com/tracking-image.png)" },
    ],
    true,
  );
  assert.match(html, /data-agent-process-status/);
  assert.match(html, /data-agent-process-step-details="web-search"/);
  assert.match(html, /data-agent-search-sources/);
  assert.match(html, /href="https:\/\/example.com\/design"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /&lt;script&gt;example&lt;\/script&gt;/);
  assert.match(html, /reuse rights have not been verified/);
  assert.doesNotMatch(html, /<img|<iframe|<script>/);
  assert.doesNotMatch(html, /tracking-image.png/);
});

test("persisted fetched source stays under its read step and does not embed remote Markdown images", async () => {
  const segment = agentMessageSegmentSchema.parse(
    JSON.parse(
      JSON.stringify({
        type: "action",
        action: {
          type: "web_fetch",
          label: "Untrusted provider label",
          labelKey: "canvas.agent.tools.webFetch",
          toolCallId: "fetch-1",
          status: "success",
          webFetch: {
            source: { title: "<script>Article</script>", url: "https://example.com/article" },
            retrievedAt: "2026-10-17T00:00:00.000Z",
          },
        },
      }),
    ),
  );
  for (const [language, label] of [
    ["en", "Read webpage"],
    ["zh-CN", "读取网页"],
  ]) {
    const html = await renderAssistantMessage(
      [segment, { type: "text", content: "![Remote image](https://example.com/tracker.png)" }],
      true,
      undefined,
      language,
    );
    assert.ok(html.includes(label));
    assert.match(
      html,
      /<details[^>]+data-agent-process-step-details="web-fetch"[^>]*>[\s\S]*data-agent-fetch-source[\s\S]*href="https:\/\/example.com\/article"[\s\S]*<\/details>/,
    );
    assert.match(html, /target="_blank" rel="noopener noreferrer"/);
    assert.match(html, /&lt;script&gt;Article&lt;\/script&gt;/);
    assert.equal((html.match(/href="https:\/\/example.com\/article"/g) ?? []).length, 1);
    assert.doesNotMatch(html, /<img|<iframe|<script>|tracker.png|Untrusted provider label/);
  }
});

test("fetch errors use localized safe copy including unknown provider error codes", async () => {
  for (const [language, locale] of [
    ["en", canvasEn],
    ["zh-CN", canvasZh],
  ] as const) {
    for (const code of [...Object.keys(locale.agent.fetchErrors), "UNKNOWN_PROVIDER_CODE"]) {
      const html = await renderAssistantMessage(
        [
          {
            type: "action",
            action: {
              type: "web_fetch",
              label: "Untrusted provider label",
              status: "error",
              errorCode: code,
              error: "Raw provider detail",
            },
          },
        ],
        false,
        undefined,
        language,
      );
      const errors = locale.agent.fetchErrors;
      assert.ok(html.includes(errors[code as keyof typeof errors] ?? errors.WEB_FETCH_FAILED));
      assert.ok(html.includes(locale.agent.tools.webFetch));
      assert.doesNotMatch(
        html,
        /Raw provider detail|Untrusted provider label|UNKNOWN_PROVIDER_CODE/,
      );
    }
  }
});

test("search errors use localized safe copy for provider status codes", async () => {
  for (const [language, locale] of [
    ["en", canvasEn],
    ["zh-CN", canvasZh],
  ] as const) {
    for (const code of [
      "WEB_SEARCH_BALANCE_REQUIRED",
      "WEB_SEARCH_BLOCKED",
      "WEB_SEARCH_NO_CONTENT",
      "WEB_SEARCH_RATE_LIMITED",
    ] as const) {
      const html = await renderAssistantMessage(
        [
          {
            type: "action",
            action: {
              type: "web_search",
              label: "Untrusted provider label",
              status: "error",
              errorCode: code,
              error: "Raw provider detail",
            },
          },
        ],
        false,
        undefined,
        language,
      );
      assert.ok(html.includes(locale.agent.searchErrors[code]));
      assert.ok(html.includes(locale.agent.tools.webSearch));
      assert.doesNotMatch(html, /Raw provider detail|Untrusted provider label/);
    }
  }
});

test("user message exposes its composer mode without relying on hover", async () => {
  const html = await renderMessage(
    "user",
    [{ type: "text", content: "Generate a product image." }],
    "image",
  );

  assert.match(html, /data-chat-message-mode="image"/);
  assert.match(html, /data-chat-message-role="user"/);
  assert.match(html, />Image</);
});

test("assistant message exposes one role label and keeps text flat", async () => {
  const html = await renderAssistantMessage([
    { type: "text", content: "First paragraph." },
    { type: "text", content: "Second paragraph." },
  ]);

  assert.match(html, /data-chat-message-role="assistant"/);
  assert.equal((html.match(/Berryon Agent/g) ?? []).length, 1);
  assert.equal((html.match(/data-agent-message-text/g) ?? []).length, 2);
  assert.doesNotMatch(html, /data-agent-message-text[^>]+bg-muted/);
});

test("assistant message renders a categorized retryable error instead of raw Error text", async () => {
  const html = await renderMessage(
    "assistant",
    [
      {
        type: "error",
        message: "This turn did not finish. Please retry.",
        code: "AGENT_PROTOCOL_VIOLATION",
        retryable: true,
      },
    ],
    "agent",
    () => undefined,
  );

  assert.match(html, /data-agent-error-card/);
  assert.match(html, /Agent did not finish/);
  assert.match(html, /Response protocol error/);
  assert.match(html, /Retry this turn/);
  assert.doesNotMatch(html, />Error:/);
});

test("a missing image reference directs the user to reselect it", async () => {
  const html = await renderMessage(
    "assistant",
    [
      {
        type: "action",
        action: {
          type: "generate_image",
          label: "Generate image",
          status: "error",
          error: "Reference image missing",
          errorCode: "MODEL_REFERENCE_NOT_FOUND",
        },
      },
      {
        type: "error",
        code: "MODEL_REFERENCE_NOT_FOUND",
        message: "Select the image again.",
        retryable: false,
      },
    ],
    "agent",
    () => undefined,
  );

  assert.match(html, /Reference image unavailable/);
  assert.match(html, /Select the image again/);
  assert.doesNotMatch(html, /Retry/);
});

test("user message renders persisted reference chips", async () => {
  const html = await renderUserMessage([
    { type: "text", content: "Use this as the reference." },
    {
      type: "references",
      items: [
        {
          id: "attached:1",
          source: "attached",
          mediaType: "image",
          url: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E",
          label: "Reference 1",
        },
      ],
    },
  ]);

  assert.match(html, /Use this as the reference/);
  assert.match(html, /Reference 1/);
  assert.match(html, /data:image\/svg\+xml/);
  assert.match(html, /data-user-reference-preview/);
  assert.match(html, /group-hover:visible/);
});

test("user message preserves interleaved text and individual reference chip order", async () => {
  const html = await renderUserMessage([
    { type: "text", content: "Before " },
    {
      type: "references",
      items: [
        {
          id: "attached:1",
          source: "attached",
          mediaType: "image",
          url: "https://cdn.berryon.ai/reference-a.webp",
          label: "Reference A",
        },
        {
          id: "attached:2",
          source: "attached",
          mediaType: "image",
          url: "https://cdn.berryon.ai/reference-b.webp",
          label: "Reference B",
        },
      ],
    },
    { type: "text", content: " after" },
  ]);

  const beforeIndex = html.indexOf("Before");
  const firstReferenceIndex = html.indexOf('data-user-reference-chip="attached:1"');
  const secondReferenceIndex = html.indexOf('data-user-reference-chip="attached:2"');
  const afterIndex = html.indexOf("after");

  assert.ok(beforeIndex >= 0);
  assert.ok(beforeIndex < firstReferenceIndex);
  assert.ok(firstReferenceIndex < secondReferenceIndex);
  assert.ok(secondReferenceIndex < afterIndex);
  assert.equal((html.match(/data-user-reference-chip=/g) ?? []).length, 2);
});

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
  assert.match(html, /object-contain/);
  assert.match(html, /aspect-ratio:1200 \/ 900/);
  assert.match(html, /aria-label="Open result 1"/);
  assert.match(html, /aria-label="Download"/);
  assert.doesNotMatch(html, /Generated image/);
});

test("assistant message renders batch image outputs inside one task card", async () => {
  const html = await renderAssistantMessage(
    agentDisplayMessageFixtures.imageGenerationBatchSucceeded,
  );

  assert.match(html, /Image generation/);
  assert.match(html, /grid-cols-2/);
  assert.match(html, /col-span-2/);
  assert.equal((html.match(/data:image\/svg\+xml,/g) ?? []).length, 3);
  assert.equal((html.match(/aspect-ratio:1200 \/ 900/g) ?? []).length, 3);
  assert.equal((html.match(/aria-label="Open result [123]"/g) ?? []).length, 3);
});

test("assistant message renders generation failure state inside the message bubble", async () => {
  const html = await renderAssistantMessage(agentDisplayMessageFixtures.generationFailed);

  assert.match(html, /Image generation/);
  assert.match(html, /Failed/);
  // Without an errorCode the card shows the localized fallback, never stored provider prose.
  assert.match(html, /Generation failed\. Please try again later\./);
  assert.doesNotMatch(html, /生成服务暂时不可用，请稍后重试。/);
  assert.match(html, /Cannot verify the charge yet/);
  assert.match(html, />Retry</);
});

test("a stored failure without an error code shows the fallback and no unverified refund", async () => {
  const html = await renderAssistantMessage([
    {
      type: "generation_task",
      taskId: "legacy",
      status: "failed",
      mediaType: "image",
      error: "Generation could not be submitted. Your credits have been refunded.",
    },
  ]);
  assert.match(html, /Generation failed\. Please try again later\./);
  assert.match(html, /Cannot verify the charge yet/);
  assert.doesNotMatch(html, /Generation could not be submitted/);
  assert.doesNotMatch(html, /Your credits have been refunded/);
});

test("assistant message renders legacy awaiting tasks without submission controls", async () => {
  const html = await renderAssistantMessage([
    { type: "text", content: "I saved the remaining directions." },
    {
      type: "generation_task",
      taskId: "task-awaiting-1",
      mediaType: "image",
      status: "awaiting_submission",
      prompt: "Editorial spa direction",
      aspectRatio: "4:5",
    },
    {
      type: "generation_task",
      taskId: "task-awaiting-2",
      mediaType: "image",
      status: "awaiting_submission",
      prompt: "Gallery installation direction",
      aspectRatio: "4:5",
    },
  ]);

  assert.equal((html.match(/Not generated/g) ?? []).length, 2);
  assert.match(html, /Editorial spa direction/);
  assert.match(html, /Gallery installation direction/);
  assert.doesNotMatch(html, /Confirm &amp; generate/);
  assert.doesNotMatch(html, />Cancel</);
});

test("assistant message renders generation submission errors inside the message bubble", async () => {
  const html = await renderAssistantMessage(
    agentDisplayMessageFixtures.generationSubmissionError,
    false,
    () => {},
  );

  assert.match(html, /Image generation/);
  assert.match(html, /generation queue unavailable/);
  assert.match(html, />Retry</);
});

test("assistant message localizes an active generation limit and renders recovery actions", async () => {
  const html = await renderAssistantMessage([
    {
      type: "action",
      action: {
        type: "generate_image",
        label: "图片生成失败",
        status: "error",
        error: "Your plan allows 2 active generation tasks.",
        errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
        errorDetails: { limit: 2, activeCount: 2, upgradeAvailable: true },
      },
    },
  ]);

  assert.match(html, /Generation task not submitted/);
  assert.match(html, /plan includes 2 concurrent task slots/);
  assert.match(html, /2 tasks are currently queued or running/);
  assert.match(html, /View tasks/);
  assert.match(html, /Upgrade plan/);
  assert.doesNotMatch(html, /Your plan allows 2 active generation tasks/);
  assert.doesNotMatch(html, /图片生成失败/);
});

test("assistant message collapses duplicate legacy active-limit notices", async () => {
  const legacyNotice: AgentMessageSegment = {
    type: "action",
    action: {
      type: "generate_image",
      label: "Image generation failed",
      status: "error",
      errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
      errorDetails: { limit: 2, activeCount: 2, upgradeAvailable: true },
    },
  };
  const html = await renderAssistantMessage([legacyNotice, legacyNotice, legacyNotice]);

  assert.equal((html.match(/Generation task not submitted/g) ?? []).length, 1);
});

test("assistant message omits the upgrade action when no higher plan is available", async () => {
  const html = await renderAssistantMessage([
    {
      type: "action",
      action: {
        type: "generate_image",
        label: "Image generation failed",
        status: "error",
        errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
        errorDetails: { limit: 12, activeCount: 12, upgradeAvailable: false },
      },
    },
  ]);

  assert.match(html, /View tasks/);
  assert.doesNotMatch(html, /Upgrade plan/);
});

test("assistant message renders its immutable Brand Kit application metadata", async () => {
  const html = await renderAssistantMessage([
    { type: "text", content: "I used the active brand direction." },
    {
      type: "brand_kit",
      status: "applied",
      brandKitId: "4fc8aca8-ab95-4f31-a2f3-af049cb7666d",
      brandNameAtGeneration: "MANKEE 馒奇",
    },
  ]);

  assert.match(html, /Brand Kit applied/);
  assert.match(html, /MANKEE 馒奇/);
  assert.match(html, /data-brand-kit-message-meta/);
});

test("a failed generation submission offers a recharge action, not only a dead retry", async () => {
  const segments: AgentMessageSegment[] = [
    {
      type: "action",
      action: {
        type: "generate_image",
        label: "生成图片",
        labelKey: "canvas.agent.tools.generateImage",
        status: "error",
        error: "Insufficient credits to submit generation task",
        errorCode: "INSUFFICIENT_CREDITS",
      },
    },
  ];
  const english = await renderAssistantMessage(segments, false, () => {});
  const chinese = await renderAssistantMessage(segments, false, () => {}, "zh-CN");

  assert.match(english, /Add credits/);
  assert.match(english, /Image generation/);
  assert.doesNotMatch(english, /生成图片/);
  assert.match(chinese, /充值/);
});

test("other failed actions replay the turn and hide the retry when no replay is available", async () => {
  const segments: AgentMessageSegment[] = [
    {
      type: "action",
      action: {
        type: "generate_image",
        label: "生成图片",
        labelKey: "canvas.agent.tools.generateImage",
        status: "error",
        error: "Provider execution failed",
        errorCode: "PROVIDER_EXECUTION_FAILED",
      },
    },
  ];
  const withReplay = await renderAssistantMessage(segments, false, () => {});
  const withoutReplay = await renderAssistantMessage(segments, false, undefined);

  assert.match(withReplay, /Retry/);
  assert.doesNotMatch(withReplay, /Add credits/);
  assert.doesNotMatch(withoutReplay, /Retry/);
});

test("a blocked prompt offers no replay that would be rejected again", async () => {
  const html = await renderAssistantMessage(
    [
      {
        type: "action",
        action: {
          type: "generate_image",
          label: "生成图片",
          status: "error",
          error: "Not allowed",
          errorCode: "GENERATION_CONTENT_BLOCKED",
        },
      },
    ],
    false,
    () => {},
  );

  assert.doesNotMatch(html, /Retry/);
  assert.doesNotMatch(html, /Add credits/);
});
