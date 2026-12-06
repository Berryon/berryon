import assert from "node:assert/strict";
import test from "node:test";
import type { AgentEvent } from "@repo/shared";
import { createInstance } from "i18next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { canvas as canvasEn } from "../../locales/en/canvas";
import { canvas as canvasZh } from "../../locales/zh-CN/canvas";
import { AgentEventCards, getToolLabel } from "./agent-event-cards";
import { getAgentEventDisplayItems } from "./agent-event-display";

const baseEvent = {
  runId: "run-1",
  createdAt: "2026-05-29T10:00:00.000Z",
};

test("applied follow-ups appear as user messages, not duplicate Agent event cards", () => {
  assert.deepEqual(
    getAgentEventDisplayItems([
      {
        ...baseEvent,
        id: "event-steer",
        type: "steering_applied",
        payload: {
          inputId: "input-1",
          clientSubmissionId: "submission-1",
          userMessageId: "message-1",
          stepIndex: 1,
          content: [{ type: "text", content: "Use blue" }],
          createdAt: baseEvent.createdAt,
        },
      },
    ]),
    [],
  );
});

test("native skill tools have distinct localized action labels", async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: "en",
    defaultNS: "canvas",
    resources: { en: { canvas: canvasEn }, "zh-CN": { canvas: canvasZh } },
  });
  for (const [language, labels] of [
    ["en", ["Load skill", "Read skill file", "Search skill content"]],
    ["zh-CN", ["加载技能", "读取技能文件", "搜索技能内容"]],
  ] as const) {
    await i18n.changeLanguage(language);
    assert.deepEqual(
      ["skill", "skill_read", "skill_search"].map((name) =>
        getToolLabel(name, undefined, (key, options) => i18n.t(key, options)),
      ),
      [...labels],
    );
  }
});

async function renderAgentEvents(events: AgentEvent[]): Promise<string> {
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
    createElement(I18nextProvider, { i18n }, createElement(AgentEventCards, { events })),
  );
}

test("AgentEventCards renders media results and tool status from event data", async () => {
  const html = await renderAgentEvents([
    {
      ...baseEvent,
      id: "event-tool",
      type: "tool_status",
      payload: {
        toolName: "generate_image",
        status: "pending",
      },
    },
    {
      ...baseEvent,
      id: "event-media",
      type: "media_result",
      payload: {
        mediaType: "image",
        url: "https://cdn.berryon.ai/result.webp",
        prompt: "Minimal coffee logo",
      },
    },
  ]);

  assert.doesNotMatch(html, /generate_image/);
  assert.match(html, /Running Image generation/);
  assert.match(html, /Generated image/);
  assert.match(html, /Minimal coffee logo/);
  assert.match(html, /https:\/\/cdn\.berryon\.ai\/result\.webp/);
});

test("AgentEventCards renders canvas change and error states", async () => {
  const html = await renderAgentEvents([
    {
      ...baseEvent,
      id: "event-canvas",
      type: "canvas_change",
      payload: {
        action: "delete",
        shapeIds: ["shape:logo"],
        summary: "Removed old logo",
      },
    },
    {
      ...baseEvent,
      id: "event-error",
      type: "error",
      payload: {
        message: "Generation failed",
        retryable: true,
      },
    },
  ]);

  assert.match(html, /Canvas updated/);
  assert.match(html, /Removed old logo/);
  assert.match(html, /Generation failed/);
});

test("AgentEventCards does not render runtime-only tool call events", async () => {
  const html = await renderAgentEvents([
    {
      ...baseEvent,
      id: "event-tool-call",
      type: "tool_call",
      payload: {
        toolCallId: "toolu_arrange",
        toolName: "arrange_shapes",
        labelKey: "canvas.agent.tools.arrangeShapes",
        input: { layout: "row", positions: [] },
      },
    },
  ]);

  assert.equal(html, "");
});

test("AgentEventCards hides successful canvas tool status behind canvas change summaries", async () => {
  const events: AgentEvent[] = [
    {
      ...baseEvent,
      id: "event-tool-1",
      type: "tool_status",
      payload: {
        toolName: "arrange_shapes",
        labelKey: "canvas.agent.tools.arrangeShapes",
        status: "success",
        mutatesCanvas: true,
      },
    },
    {
      ...baseEvent,
      id: "event-canvas-1",
      type: "canvas_change",
      payload: {
        action: "arrange",
        shapeIds: ["shape:1", "shape:2"],
      },
    },
  ];

  const displayItems = getAgentEventDisplayItems(events);
  const html = await renderAgentEvents(events);

  assert.equal(displayItems.length, 1);
  assert.equal(displayItems[0].type, "canvas_change");
  assert.doesNotMatch(html, /canvas\.agent\.tools/);
  assert.doesNotMatch(html, /arrange_shapes/);
  assert.match(html, /Canvas updated/);
  assert.match(html, /Arranged 2 shapes/);
});

test("AgentEventCards groups repeated same-kind action events for display", async () => {
  const events: AgentEvent[] = [
    {
      ...baseEvent,
      id: "event-canvas-1",
      type: "canvas_change",
      payload: {
        action: "arrange",
        shapeIds: ["shape:1", "shape:2"],
      },
    },
    {
      ...baseEvent,
      id: "event-canvas-2",
      type: "canvas_change",
      payload: {
        action: "arrange",
        shapeIds: ["shape:2", "shape:3"],
      },
    },
    {
      ...baseEvent,
      id: "event-tool-1",
      type: "tool_status",
      payload: {
        toolName: "generate_image",
        labelKey: "canvas.agent.tools.generateImage",
        status: "pending",
      },
    },
    {
      ...baseEvent,
      id: "event-tool-2",
      type: "tool_status",
      payload: {
        toolName: "generate_image",
        labelKey: "canvas.agent.tools.generateImage",
        status: "pending",
      },
    },
  ];

  const displayItems = getAgentEventDisplayItems(events);
  const html = await renderAgentEvents(events);

  assert.equal(displayItems.length, 2);
  assert.equal(displayItems[0].type, "canvas_change");
  assert.equal(displayItems[0].count, 2);
  assert.equal(displayItems[1].type, "tool_status");
  assert.equal(displayItems[1].count, 2);
  assert.match(html, /Arranged 3 shapes · 2 updates/);
  assert.match(html, /Running Image generation × 2/);
  assert.doesNotMatch(html, /canvas\.agent\.tools/);
});

test("AgentEventCards shows only the final acknowledgement for one canvas tool call", () => {
  const events: AgentEvent[] = [
    {
      ...baseEvent,
      id: "event-dispatched",
      type: "tool_status",
      payload: {
        toolCallId: "tool-call-1",
        toolName: "move_shape",
        status: "dispatched",
        mutatesCanvas: true,
      },
    },
    {
      ...baseEvent,
      id: "event-error",
      type: "tool_status",
      payload: {
        toolCallId: "tool-call-1",
        toolName: "move_shape",
        status: "error",
        error: "Canvas action or save failed",
        mutatesCanvas: true,
      },
    },
  ];

  const displayItems = getAgentEventDisplayItems(events);
  assert.equal(displayItems.length, 1);
  assert.equal(displayItems[0].type, "tool_status");
  if (displayItems[0].type === "tool_status") {
    assert.equal(displayItems[0].event.payload.status, "error");
  }
});

test("AgentEventCards localizes active generation limits without exposing backend copy", async () => {
  const html = await renderAgentEvents([
    {
      ...baseEvent,
      id: "event-active-limit",
      type: "tool_status",
      payload: {
        toolName: "generate_image",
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
});

test("AgentEventCards resolves generation tool_status errors from errorCode without leaking raw vendor strings", async () => {
  const html = await renderAgentEvents([
    {
      ...baseEvent,
      id: "event-policy-error",
      type: "tool_status",
      payload: {
        toolName: "generate_image",
        status: "error",
        taskId: "task-policy-1",
        errorCode: "PROVIDER_CONTENT_POLICY",
        error: "errors.provider.contentPolicy",
      },
    },
    {
      ...baseEvent,
      id: "event-opaque-error",
      type: "tool_status",
      payload: {
        toolName: "generate_image",
        status: "error",
        taskId: "task-opaque-2",
        errorCode: "provider_failed",
        error: "你的请求未通过内容安全审核（本次仅收输入费不收输出费）",
      },
    },
  ]);

  assert.match(html, /The model service declined this request during content review/);
  assert.match(html, /Generation failed\. Please try again later\./);
  assert.doesNotMatch(html, /errors\.provider\.contentPolicy/);
  assert.doesNotMatch(html, /仅收输入费/);
});
