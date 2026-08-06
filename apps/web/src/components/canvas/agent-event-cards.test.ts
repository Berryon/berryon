import assert from "node:assert/strict";
import test from "node:test";
import type { AgentEvent } from "@repo/shared";
import { createInstance } from "i18next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { canvas as canvasEn } from "../../locales/en/canvas";
import { AgentEventCards } from "./agent-event-cards";
import { getAgentEventDisplayItems } from "./agent-event-display";

const baseEvent = {
  runId: "run-1",
  createdAt: "2026-05-29T10:00:00.000Z",
};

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
        url: "https://cdn.berryon.art/result.webp",
        prompt: "Minimal coffee logo",
      },
    },
  ]);

  assert.doesNotMatch(html, /generate_image/);
  assert.match(html, /Running Image generation/);
  assert.match(html, /Generated image/);
  assert.match(html, /Minimal coffee logo/);
  assert.match(html, /https:\/\/cdn\.berryon\.art\/result\.webp/);
});

test("AgentEventCards suppresses confirmation requests and renders canvas change and error states", async () => {
  const html = await renderAgentEvents([
    {
      ...baseEvent,
      id: "event-confirm",
      type: "confirmation_request",
      payload: {
        confirmationId: "confirm-1",
        title: "Delete old logo?",
        message: "This will remove one canvas shape.",
        destructive: true,
        estimatedCredits: 8,
        costEstimateKind: "exact",
      },
    },
    {
      ...baseEvent,
      id: "event-confirm-bounded",
      type: "confirmation_request",
      payload: {
        confirmationId: "confirm-2",
        title: "Generate video?",
        message: "The selected model is no longer available, so the agent can only show a range.",
        estimatedCreditsRange: { min: 40, max: 160 },
        costEstimateKind: "bounded",
      },
    },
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

  assert.doesNotMatch(html, /Delete old logo\?/);
  assert.doesNotMatch(html, /This will remove one canvas shape/);
  assert.doesNotMatch(html, /8 credits/);
  assert.doesNotMatch(html, /40-160 credits/);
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
