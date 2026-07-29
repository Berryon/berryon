import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import type { AgentEvent } from "@repo/shared";
import { getVisibleAgentEvents } from "./chat-panel-visible-events";

test("chat panel keeps composer visually separated from the message stream", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");

  assert.match(source, /import \{ BetaBadge \} from "@\/components\/common\/beta-badge"/);
  assert.match(source, /import \{ ChatPanelComposer \} from "\.\/chat-panel-composer"/);
  assert.match(source, /import \{ ChatPanelContent \} from "\.\/chat-panel-content"/);
  assert.match(source, /<ChatPanelContent \/>/);
  assert.match(source, /<ChatPanelComposer disabled=\{!isMessageHistoryReady\} \/>/);
  assert.match(source, /setIsMessageHistoryReady\(true\)/);
  assert.match(source, /<BetaBadge label=\{t\("chat\.betaLabel"\)\} \/>/);
  assert.match(source, /border-t border-border\/80/);
  assert.match(source, /hsl\(var\(--background\)\/0\.12\)/);
});

test("chat panel composer exposes stronger chat affordances", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");
  const controlsSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-controls.tsx"),
    "utf8",
  );
  const contextSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-context-row.tsx"),
    "utf8",
  );

  assert.match(source, /localStorage/);
  assert.match(source, /rounded-\[24px\]/);
  assert.match(source, /<ComposerControlRow/);
  assert.match(controlsSource, /onInterrupt/);
  assert.match(controlsSource, /chat\.sendMessage/);
  assert.match(contextSource, /chat\.selectedContextLabel/);
  assert.match(source, /autoFocus|focus\(\)/);
});

test("chat panel model picker floats above the composer and keeps labels single-line", () => {
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );
  const controlsSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-controls.tsx"),
    "utf8",
  );
  const modelSelectSource = readFileSync(resolve(import.meta.dirname, "model-select.tsx"), "utf8");

  assert.match(composerSource, /data-agent-composer-shell/);
  assert.match(modelSelectSource, /createPortal/);
  assert.match(modelSelectSource, /COMPOSER_SHELL_SELECTOR/);
  assert.match(modelSelectSource, /position: "fixed"/);
  assert.match(modelSelectSource, /trigger\.closest\(COMPOSER_SHELL_SELECTOR\)/);
  assert.match(modelSelectSource, /truncate whitespace-nowrap/);
  assert.match(modelSelectSource, /triggerVariant/);
  assert.match(controlsSource, /triggerVariant="icon"/);
  assert.match(controlsSource, /w-8 shrink-0/);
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
  assert.match(topBarSource, /focus-within:border-ring\/80/);
  assert.match(topBarSource, /bg-background\/0 px-4/);
  assert.doesNotMatch(topBarSource, /h-8 w-32 rounded-md border/);
  assert.match(topBarSource, /className="block min-w-0 flex-1 truncate/);
});

test("chat panel composer lets users remove individual selected canvas context chips", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "chat-composer-context-row.tsx"),
    "utf8",
  );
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

test("chat panel content offers focused starter scenarios", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );
  const bubbleSource = readFileSync(
    resolve(import.meta.dirname, "agent-message-bubble.tsx"),
    "utf8",
  );

  assert.match(source, /chat\.emptyTitle/);
  assert.match(source, /chat\.emptyDescription/);
  assert.match(source, /chat\.starterPrompts/);
  assert.match(source, /setComposerDraft\(prompt\)/);
  assert.match(source, /composer\.focus\(\)/);
  assert.match(source, /composer\.setSelectionRange\(prompt\.length, prompt\.length\)/);
  assert.match(composerSource, /data-agent-composer-input/);
  assert.doesNotMatch(composerSource, /composerSubmission/);
  assert.doesNotMatch(source, /AgentSkillPicker/);
  assert.match(bubbleSource, /max-w-\[80%\]|max-w-\[78%\]/);
});

test("chat panel presents one Agent thinking pill with the shaping orb", () => {
  const controlsSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-controls.tsx"),
    "utf8",
  );
  const panelSource = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");
  const panelContentSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-content.tsx"),
    "utf8",
  );
  const thinkingIndicatorPath = resolve(import.meta.dirname, "agent-thinking-indicator.tsx");
  assert.equal(existsSync(thinkingIndicatorPath), true, "Agent thinking indicator should exist");
  const thinkingIndicatorSource = readFileSync(thinkingIndicatorPath, "utf8");
  const globalStyles = readFileSync(resolve(import.meta.dirname, "../../index.css"), "utf8");
  const enLocale = readFileSync(
    resolve(import.meta.dirname, "../../locales/en/canvas-chat.ts"),
    "utf8",
  );
  const zhLocale = readFileSync(
    resolve(import.meta.dirname, "../../locales/zh-CN/canvas-chat.ts"),
    "utf8",
  );
  const contentSource = readFileSync(
    resolve(import.meta.dirname, "agent-message-bubble.tsx"),
    "utf8",
  );

  assert.match(panelContentSource, /<AgentThinkingIndicator \/>/);
  assert.match(panelContentSource, /showThinking = isWorking && !hasVisibleAssistantResponse/);
  assert.match(panelContentSource, /segment\.type === "text" && segment\.content\.trim\(\)/);
  assert.match(panelContentSource, /showThinking \? <AgentThinkingIndicator \/>/);
  assert.match(thinkingIndicatorSource, /state="shaping"/);
  assert.match(thinkingIndicatorSource, /size=\{20\}/);
  assert.match(thinkingIndicatorSource, /chat\.workingLabel/);
  assert.match(thinkingIndicatorSource, /className="agent-thinking-shimmer"/);
  assert.doesNotMatch(thinkingIndicatorSource, /data-text/);
  assert.doesNotMatch(globalStyles, /\.agent-thinking-shimmer::before/);
  assert.match(globalStyles, /background-clip: text/);
  assert.match(globalStyles, /@keyframes agent-thinking-shimmer/);
  assert.match(globalStyles, /prefers-reduced-motion: reduce/);
  assert.match(enLocale, /workingLabel: "Agent thinking…"/);
  assert.match(zhLocale, /workingLabel: "Agent 思考中…"/);
  assert.doesNotMatch(panelSource, /SpinnerGapIcon/);
  assert.doesNotMatch(panelContentSource, /SpinnerGapIcon/);
  assert.match(controlsSource, /chat\.stopGeneration/);
  assert.match(contentSource, /chat\.retryAction/);
  assert.match(contentSource, /chat\.errorStateLabel/);
});

test("chat panel content renders Agent Runtime v2 event cards when a run is active", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");

  assert.match(source, /import \{ AgentEventCards \} from "\.\/agent-event-cards"/);
  assert.match(source, /activeRunId/);
  assert.match(source, /agentEventsByRunId/);
  assert.match(source, /<AgentEventCards[\s\S]*events=\{visibleAgentEvents\}/);
  assert.doesNotMatch(source, /useAgentStore\.subscribe/);
});

test("chat panel does not wire confirmation cards into the user timeline", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");

  assert.doesNotMatch(source, /decideAgentConfirmation/);
  assert.doesNotMatch(source, /handleConfirmConfirmation/);
  assert.doesNotMatch(source, /handleCancelConfirmation/);
  assert.doesNotMatch(source, /onConfirmConfirmation/);
  assert.doesNotMatch(source, /onCancelConfirmation/);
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

test("agent generation task cards preserve output ratios without cropping media", () => {
  const source = readFileSync(resolve(import.meta.dirname, "agent-message-bubble.tsx"), "utf8");

  assert.match(source, /getAgentTaskResultAspectRatio\(result, task\)/);
  assert.match(source, /getAgentTaskResultGridClass\(results\.length\)/);
  assert.match(source, /object-contain/);
});

test("chat panel suppresses confirmation events and keeps errors visible with chat history", () => {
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

  assert.deepEqual(getVisibleAgentEvents([confirmationEvent, errorEvent], true), [errorEvent]);
  assert.deepEqual(getVisibleAgentEvents([confirmationEvent], false), []);
});

test("chat panel hydrates Agent Runtime v2 events when a project is open", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");

  assert.match(source, /import \{ useAgentEvents \} from "@\/hooks\/use-agent-events"/);
  assert.match(source, /useAgentEvents\(projectId \?\? undefined\)/);
});

test("chat panel empty state keeps Product Skills out of the starter scenarios", () => {
  const contentSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-content.tsx"),
    "utf8",
  );

  assert.match(contentSource, /STARTER_PROMPTS/);
  assert.doesNotMatch(contentSource, /AgentSkillPicker/);
  assert.doesNotMatch(contentSource, /chat\.skills\./);
});

test("agent client sends selected Product Skill with the chat request", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../../lib/agent/agent-client.ts"),
    "utf8",
  );

  assert.match(source, /selectedSkillId/);
  assert.match(source, /setSelectedSkillId\(null\)/);
});
