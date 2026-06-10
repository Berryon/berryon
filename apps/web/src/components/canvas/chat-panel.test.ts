import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import type { AgentEvent } from "@repo/shared";
import { getVisibleAgentEvents } from "./chat-panel-visible-events";

test("chat panel keeps composer visually separated from the message stream", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");

  assert.match(source, /import \{ ChatPanelComposer \} from "\.\/chat-panel-composer"/);
  assert.match(source, /import \{ ChatPanelContent \} from "\.\/chat-panel-content"/);
  assert.match(source, /<ChatPanelContent \/>/);
  assert.match(source, /<ChatPanelComposer(?:\s+[^>]*)?\/>/);
  assert.match(source, /border-t border-border\/80/);
  assert.match(source, /hsl\(var\(--background\)\/0\.12\)/);
});

test("chat panel composer exposes stronger chat affordances", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");

  assert.match(source, /localStorage/);
  assert.match(source, /chat\.composerHint/);
  assert.match(source, /chat\.composerHintNewline/);
  assert.match(source, /chat\.selectedContextLabel/);
  assert.match(source, /autoFocus|focus\(\)/);
});

test("chat panel exposes a resizable dock edge for width changes", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");
  const topBarSource = readFileSync(resolve(import.meta.dirname, "canvas-top-bar.tsx"), "utf8");
  const enLocale = readFileSync(
    resolve(import.meta.dirname, "../../locales/en/canvas-chat.ts"),
    "utf8",
  );
  const zhLocale = readFileSync(
    resolve(import.meta.dirname, "../../locales/zh-CN/canvas-chat.ts"),
    "utf8",
  );

  assert.match(source, /role="separator"/);
  assert.match(source, /chat\.resizePanel/);
  assert.match(source, /onPointerDown=\{handleResizePointerDown\}/);
  assert.match(source, /cursor-col-resize/);
  assert.match(source, /aria-valuenow=\{agentPanelWidth\}/);
  assert.match(topBarSource, /agentPanelWidth \+ AGENT_PANEL_TOP_BAR_GAP/);
  assert.match(enLocale, /resizePanel/);
  assert.match(zhLocale, /resizePanel/);
});

test("canvas top bar caps the project name save capsule width", () => {
  const topBarSource = readFileSync(resolve(import.meta.dirname, "canvas-top-bar.tsx"), "utf8");

  assert.match(topBarSource, /max-w-\[300px\]/);
  assert.match(topBarSource, /overflow-hidden rounded-full/);
  assert.match(topBarSource, /className="block min-w-0 flex-1 truncate/);
});

test("chat panel composer lets users remove individual selected canvas context chips", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");
  const enLocale = readFileSync(
    resolve(import.meta.dirname, "../../locales/en/canvas-chat.ts"),
    "utf8",
  );
  const zhLocale = readFileSync(
    resolve(import.meta.dirname, "../../locales/zh-CN/canvas-chat.ts"),
    "utf8",
  );

  assert.match(source, /removeShapeFromCanvasSelection/);
  assert.match(source, /onRemove/);
  assert.match(source, /group-hover:opacity-100/);
  assert.match(source, /XIcon/);
  assert.match(source, /chat\.removeSelectedContextItem/);
  assert.doesNotMatch(source, /handleClearSelection/);
  assert.match(enLocale, /removeSelectedContextItem/);
  assert.match(zhLocale, /removeSelectedContextItem/);
});

test("chat panel content exposes actionable empty-state prompts and clearer message hierarchy", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");
  const bubbleSource = readFileSync(
    resolve(import.meta.dirname, "agent-message-bubble.tsx"),
    "utf8",
  );

  assert.match(source, /chat\.starterPromptCreate/);
  assert.match(source, /chat\.starterPromptSelection/);
  assert.match(source, /chat\.starterPromptIdeas/);
  assert.match(source, /setComposerDraft|onStarterPrompt/);
  assert.match(bubbleSource, /max-w-\[80%\]|max-w-\[78%\]/);
});

test("chat panel surfaces clearer working and retry feedback", () => {
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );
  const contentSource = readFileSync(
    resolve(import.meta.dirname, "agent-message-bubble.tsx"),
    "utf8",
  );

  assert.match(composerSource, /chat\.workingLabel/);
  assert.match(composerSource, /chat\.stopGenerationHint/);
  assert.match(contentSource, /chat\.retryAction/);
  assert.match(contentSource, /chat\.errorStateLabel/);
});

test("chat panel content renders Agent Runtime v2 event cards when a run is active", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");

  assert.match(source, /import \{ AgentEventCards \} from "\.\/agent-event-cards"/);
  assert.match(source, /activeRunId/);
  assert.match(source, /agentEventsByRunId/);
  assert.match(source, /<AgentEventCards[\s\S]*events=\{visibleAgentEvents\}/);
});

test("chat panel wires confirmation cards to backend decisions", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");

  assert.match(source, /decideAgentConfirmation/);
  assert.match(source, /handleConfirmConfirmation/);
  assert.match(source, /handleCancelConfirmation/);
  assert.match(source, /onConfirmConfirmation=\{handleConfirmConfirmation\}/);
  assert.match(source, /onCancelConfirmation=\{handleCancelConfirmation\}/);
});

test("chat panel hides runtime-only event cards from the user-facing timeline", () => {
  const textEvent = {
    id: "event-text",
    runId: "run-1",
    createdAt: "2026-05-30T15:01:33.000Z",
    type: "text_segment",
    payload: { role: "user", text: "告诉我画布里有什么" },
  } satisfies AgentEvent;
  const toolCallEvent = {
    id: "event-tool-call",
    runId: "run-1",
    createdAt: "2026-05-30T15:01:33.500Z",
    type: "tool_call",
    payload: {
      toolCallId: "toolu_arrange",
      toolName: "arrange_shapes",
      input: { layout: "row", positions: [] },
    },
  } satisfies AgentEvent;
  const toolEvent = {
    id: "event-tool",
    runId: "run-1",
    createdAt: "2026-05-30T15:01:34.000Z",
    type: "tool_status",
    payload: { toolName: "arrange_shapes", status: "pending" },
  } satisfies AgentEvent;

  assert.deepEqual(getVisibleAgentEvents([textEvent, toolCallEvent, toolEvent], true), [toolEvent]);
  assert.deepEqual(getVisibleAgentEvents([textEvent, toolCallEvent], true), []);
  assert.deepEqual(getVisibleAgentEvents([textEvent, toolCallEvent], false), [textEvent]);
});

test("chat panel keeps generation status and media results inside message-owned task cards", () => {
  const generationToolEvent = {
    id: "event-generate",
    runId: "run-1",
    createdAt: "2026-05-31T10:00:00.000Z",
    type: "tool_status",
    payload: {
      toolName: "generate_image",
      status: "pending",
      taskId: "11111111-1111-4111-8111-111111111111",
    },
  } satisfies AgentEvent;
  const mediaResultEvent = {
    id: "event-media",
    runId: "run-1",
    createdAt: "2026-05-31T10:01:00.000Z",
    type: "media_result",
    payload: {
      mediaType: "image",
      url: "https://cdn.berryon.art/result.webp",
      taskId: "11111111-1111-4111-8111-111111111111",
    },
  } satisfies AgentEvent;

  assert.deepEqual(getVisibleAgentEvents([generationToolEvent, mediaResultEvent], true), []);
  assert.deepEqual(getVisibleAgentEvents([generationToolEvent, mediaResultEvent], false), [
    generationToolEvent,
    mediaResultEvent,
  ]);
});

test("chat panel keeps confirmation and error events visible with chat history", () => {
  const confirmationEvent = {
    id: "event-confirmation",
    runId: "run-1",
    createdAt: "2026-05-31T10:02:00.000Z",
    type: "confirmation_request",
    payload: {
      confirmationId: "confirm-1",
      message: "Delete the selected shape?",
      status: "pending",
    },
  } satisfies AgentEvent;
  const errorEvent = {
    id: "event-error",
    runId: "run-1",
    createdAt: "2026-05-31T10:03:00.000Z",
    type: "error",
    payload: {
      message: "Generation failed",
      retryable: true,
    },
  } satisfies AgentEvent;

  assert.deepEqual(getVisibleAgentEvents([confirmationEvent, errorEvent], true), [
    confirmationEvent,
    errorEvent,
  ]);
});

test("chat panel hydrates Agent Runtime v2 events when a project is open", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");

  assert.match(source, /import \{ useAgentEvents \} from "@\/hooks\/use-agent-events"/);
  assert.match(source, /useAgentEvents\(projectId \?\? undefined\)/);
});

test("chat panel renders Product Skill picker only in the empty state", () => {
  const contentSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-content.tsx"),
    "utf8",
  );
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );

  assert.match(contentSource, /import \{ AgentSkillPicker \} from "\.\/agent-skill-picker"/);
  assert.match(contentSource, /<AgentSkillPicker \/>/);
  assert.doesNotMatch(
    composerSource,
    /import \{ AgentSkillPicker \} from "\.\/agent-skill-picker"/,
  );
  assert.doesNotMatch(composerSource, /<AgentSkillPicker \/>/);
});

test("agent client sends selected Product Skill with the chat request", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../../lib/agent/agent-client.ts"),
    "utf8",
  );

  assert.match(source, /selectedSkillId/);
  assert.match(source, /setSelectedSkillId\(null\)/);
});

test("agent client confirms pending tool actions through the shared SSE action path", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../../lib/agent/agent-client.ts"),
    "utf8",
  );

  assert.match(source, /confirmations\/\$\{decision\}/);
  assert.match(source, /streamEvents/);
  assert.match(source, /processSSEEvent\(`event: \$\{event\.event\}\\ndata: \$\{event\.data\}`/);
});
