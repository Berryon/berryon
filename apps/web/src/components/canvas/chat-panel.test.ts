import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import type { AgentEvent } from "@repo/shared";
import { serializeComposerDocument } from "./chat-composer-document";
import { canClearCapturedDraft } from "./chat-composer-intent";
import { getVisibleAgentEvents } from "./chat-panel-visible-events";

test("chat panel keeps composer visually separated from the message stream", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");

  assert.match(source, /import \{ ChatPanelComposer \} from "\.\/chat-panel-composer"/);
  assert.match(source, /import \{ ChatPanelContent \} from "\.\/chat-panel-content"/);
  assert.match(source, /<ChatPanelContent/);
  assert.match(source, /setIsMessageHistoryReady\(true\)/);
  // The project menu heads the panel instead of an "Agent" title.
  assert.match(source, /\{header\}/);
  assert.match(source, /border-t border-border\/80/);
  assert.match(source, /hsl\(var\(--background\)\/0\.12\)/);
});

test("chat panel composer exposes stronger chat affordances", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");
  const controlsSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-controls.tsx"),
    "utf8",
  );
  const editorSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-editor.tsx"),
    "utf8",
  );

  assert.match(source, /localStorage/);
  assert.match(source, /rounded-\[24px\]/);
  assert.match(source, /<ChatComposerEditor/);
  assert.match(source, /<ComposerControlRow/);
  assert.match(controlsSource, /onInterrupt/);
  assert.match(controlsSource, /chat\.sendMessage/);
  assert.match(controlsSource, /PromptLibraryPopover/);
  assert.match(controlsSource, /AtIcon/);
  assert.doesNotMatch(editorSource, /replacePendingNodes/);
});

test("chat composer makes generation modes visually unambiguous", () => {
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );
  const controlsSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-controls.tsx"),
    "utf8",
  );
  const modeSwitchSource = readFileSync(
    resolve(import.meta.dirname, "chat-mode-switch.tsx"),
    "utf8",
  );
  const globalStyles = readFileSync(resolve(import.meta.dirname, "../../index.css"), "utf8");

  assert.match(composerSource, /chat-composer-agent-surface/);
  assert.doesNotMatch(composerSource, /ShineBorder/);
  assert.match(controlsSource, /agent: ArrowUpIcon/);
  assert.match(controlsSource, /"generate-image": ImageIcon/);
  assert.match(controlsSource, /"generate-video": FilmStripIcon/);
  assert.match(modeSwitchSource, /FilmStripIcon/);
  assert.match(globalStyles, /prefers-reduced-motion: reduce/);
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
  const modelPreferenceSource = readFileSync(
    resolve(import.meta.dirname, "chat-model-preferences.tsx"),
    "utf8",
  );

  assert.match(composerSource, /data-agent-composer-shell/);
  assert.match(modelPreferenceSource, /PopoverContent/);
  assert.match(modelPreferenceSource, /TabsList/);
  assert.match(modelPreferenceSource, /Switch/);
  assert.match(modelPreferenceSource, /chatAutoModel/);
  assert.match(controlsSource, /ChatModelPreferences/);
});

test("chat panel docks left with a resizable right edge", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");
  const canvasSource = readFileSync(resolve(import.meta.dirname, "tldraw-canvas.tsx"), "utf8");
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
  assert.match(source, /fixed inset-y-0 left-0/);
  assert.match(source, /-right-1\.5/);
  assert.match(source, /drag\.startWidth \+ event\.clientX - drag\.startX/);
  // Left-side canvas chrome offsets itself by the docked panel's width.
  assert.match(canvasSource, /"--agent-dock-inset"/);
  assert.match(enLocale, /resizePanel/);
  assert.match(zhLocale, /resizePanel/);
});

test("project menu heads the Agent panel and floats only while it is closed", () => {
  const topBarSource = readFileSync(resolve(import.meta.dirname, "canvas-top-bar.tsx"), "utf8");
  const menuSource = readFileSync(resolve(import.meta.dirname, "canvas-project-menu.tsx"), "utf8");
  const canvasSource = readFileSync(resolve(import.meta.dirname, "tldraw-canvas.tsx"), "utf8");

  // The project name is the menu trigger and stays truncated.
  assert.match(menuSource, /truncate md:max-w-\[240px\]/);
  assert.match(menuSource, /topBar\.rename/);
  assert.match(menuSource, /topBar\.saveNow/);
  assert.match(canvasSource, /header=\{\s*<CanvasProjectMenu\s+variant="embedded"/);
  assert.match(topBarSource, /isAgentPanelOpen \? null/);
  // Publishing moves into the Share dialog; brand kit moves into the Agent composer.
  assert.match(topBarSource, /onPublishToExplore=/);
  assert.doesNotMatch(topBarSource, /t\("publish\.button"\)/);
  assert.doesNotMatch(topBarSource, /BrandKit/);
  assert.match(canvasSource, /composerAccessory=\{\s*<BrandKitChip/);
  // The collapsed Agent is a floating launcher at the bottom-left dock edge, not inside the menu;
  // its name and Beta label move into the open panel's header.
  const launcherSource = readFileSync(
    resolve(import.meta.dirname, "canvas-agent-launcher.tsx"),
    "utf8",
  );
  const panelSource = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");
  assert.match(topBarSource, /<CanvasAgentLauncher \/>/);
  assert.match(launcherSource, /fixed bottom-36 left-4/);
  assert.match(launcherSource, /md:bottom-3 md:left-3/);
  assert.match(launcherSource, /chat\.openAssistant/);
  assert.doesNotMatch(topBarSource, /BetaBadge/);
  assert.match(panelSource, /<BetaBadge label=\{t\("chat\.betaLabel"\)\}/);
});

test("chat panel composer keeps canvas references inline and independently removable", () => {
  const editorSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-editor.tsx"),
    "utf8",
  );
  const nodeSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-reference-node.tsx"),
    "utf8",
  );
  const documentSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-document.ts"),
    "utf8",
  );

  assert.doesNotMatch(editorSource, /lastBlurSelectionRef/);
  assert.doesNotMatch(editorSource, /replacePendingReferences/);
  assert.match(editorSource, /item\.name\?\.trim/);
  assert.match(nodeSource, /data-pending/);
  assert.match(nodeSource, /aria-live/);
  assert.match(nodeSource, /deleteNode/);
  assert.match(documentSource, /appendReference/);
});

test("chat panel composer uploads dropped image files as references", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");

  assert.match(source, /onDrop=\{handleReferenceDrop\}/);
  assert.match(source, /event\.dataTransfer\.files/);
  assert.match(source, /handleReferenceFiles\(Array\.from\(event\.dataTransfer\.files\)\)/);
  assert.match(source, /chat\.dropReferenceImages/);
});

test("chat panel sticks to the latest message and offers a jump-to-bottom button", () => {
  const panelSource = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");
  const contentSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-content.tsx"),
    "utf8",
  );
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );

  assert.match(contentSource, /chatScrollRequest/);
  assert.match(contentSource, /lastScrollRequestRef/);
  assert.match(contentSource, /updateFollowEnabled\(true\)/);
  assert.match(contentSource, /ResizeObserver/);
  assert.match(contentSource, /observer\.observe\(content\)/);
  assert.match(contentSource, /contentRef/);
  assert.match(contentSource, /onScroll=\{handleScroll\}/);
  assert.match(contentSource, /SCROLL_FOLLOW_THRESHOLD/);
  assert.match(contentSource, /chat\.scrollToBottom/);
  assert.match(contentSource, /handleJumpToBottom/);
  assert.match(contentSource, /useRef\(false\)/);
  assert.match(contentSource, /\[chatScrollRequest, hasChatContent, updateFollowEnabled\]/);
  assert.doesNotMatch(
    contentSource,
    /if \(!el \|\| !content \|\| !hasChatContent\) return;\s*el\.scrollTop/,
  );
  assert.match(panelSource, /hydrateMessages\(\s*projectId,\s*mergeProjectActivityMessages/);
  assert.match(panelSource, /directGenerationsOnly: true/);
  assert.match(panelSource, /orderBy: "createdAt"/);
  assert.match(panelSource, /fetchAgentMessagePage\(projectId, \{/);
  assert.match(panelSource, /direction: "older"/);
  assert.match(panelSource, /direction: "newer"/);
  assert.match(panelSource, /prependOlderMessages\(/);
  assert.match(panelSource, /appendNewerMessages\(projectId, page\.messages, userId\)/);
  assert.match(panelSource, /hasOlderMessages=\{hasMoreOlder \|\| hasMoreOlderTasks\}/);
  assert.match(contentSource, /LOAD_OLDER_THRESHOLD/);
  assert.match(contentSource, /onLoadOlder\(\)/);
  assert.match(contentSource, /pendingOlderAnchorRef/);
  assert.match(contentSource, /el\.scrollTop = pending\.scrollTop/);
  assert.match(composerSource, /requestChatScrollToBottom\(\)/);
});

test("chat panel composer guards direct generation against double submit", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");
  const controlsSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-controls.tsx"),
    "utf8",
  );

  assert.match(source, /const \[isSubmitting, setIsSubmitting\] = useState\(false\)/);
  assert.match(source, /if \(submittingRef.current\) return;/);
  assert.match(source, /!isSubmitting &&/);
  assert.match(source, /setIsSubmitting\(true\)/);
  assert.match(source, /finally \{\s*releaseCapture\(\)/);
  assert.match(controlsSource, /isSubmitting \? \(\s*<BerryOrbit/);
  assert.match(controlsSource, /isSubmitting/);
});

test("direct generation shows the user message before submission and rolls it back on failure", () => {
  const sendSource = readFileSync(
    resolve(import.meta.dirname, "use-chat-direct-generation-send.ts"),
    "utf8",
  );
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );

  const optimisticMessageIndex = sendSource.indexOf(
    'const userMessageId = addMessageSegments("user", userSegments, mediaType)',
  );
  const imageSubmissionIndex = sendSource.indexOf("task = await submitImageTask");
  assert.ok(optimisticMessageIndex >= 0);
  assert.ok(imageSubmissionIndex > optimisticMessageIndex);
  assert.match(sendSource, /removeMessage\(userMessageId\)/);
  assert.match(composerSource, /composerEditorRef\.current\?\.restore\(snapshot\)/);
});

test("chat panel composer reuses the confirmed snapshot for direct generation", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");

  assert.match(source, /handleDirectGenerationSend\(snapshot\)/);
  assert.doesNotMatch(
    source,
    /handleDirectGenerationSend\(\)[\s\S]{0,120}composerEditorRef\.current\?\.confirmPending\(\)/,
  );
});

test("home prompt fallbacks restore into the Agent composer", () => {
  const source = readFileSync(resolve(import.meta.dirname, "auto-generate-on-mount.tsx"), "utf8");

  assert.match(source, /restoreHomeGenerationPreferences/);
  assert.match(source, /createHomeComposerDocument/);
  assert.doesNotMatch(source, /setCurrentPrompt/);
});

test("chat panel content offers mode-aware starter scenarios", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );
  const editorSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-editor.tsx"),
    "utf8",
  );
  const bubbleSource = readFileSync(
    resolve(import.meta.dirname, "agent-message-bubble.tsx"),
    "utf8",
  );

  assert.match(source, /CHAT_MODE_CONTENT/);
  assert.match(source, /modeContent\.starterPromptKeys/);
  assert.match(source, /chat\.modeContent/);
  assert.match(composerSource, /getChatModePlaceholderKey/);
  assert.match(composerSource, /chatComposerMode === "agent"/);
  assert.match(composerSource, /selectedCanvasReferences\.length > 0/);
  assert.match(source, /setComposerDraft\(prompt\)/);
  assert.match(source, /data-agent-composer-input/);
  assert.doesNotMatch(source, /setSelectionRange/);
  assert.match(editorSource, /data-agent-composer-input/);
  assert.doesNotMatch(composerSource, /composerSubmission/);
  assert.doesNotMatch(source, /AgentSkillPicker/);
  assert.match(bubbleSource, /max-w-\[80%\]|max-w-\[78%\]/);
});

test("Agent loading labels use shared shimmer with reduced-motion support", () => {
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
  const agentIconSource = readFileSync(resolve(import.meta.dirname, "agent-icon.tsx"), "utf8");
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

  assert.match(thinkingIndicatorSource, /<AgentIcon working/);
  assert.doesNotMatch(thinkingIndicatorSource, /ThinkingOrb|thinking-orbs/);
  assert.match(thinkingIndicatorSource, /chat\.workingLabel/);
  assert.match(thinkingIndicatorSource, /<Shimmer>/);
  assert.doesNotMatch(thinkingIndicatorSource, /data-text/);
  assert.doesNotMatch(globalStyles, /\.text-shimmer::before/);
  assert.match(globalStyles, /background-clip: text/);
  assert.match(globalStyles, /@keyframes text-shimmer/);
  assert.match(globalStyles, /agent-mark-wave-flow/);
  assert.match(globalStyles, /agent-mark-phase-flow 5s linear infinite/);
  assert.match(globalStyles, /prefers-reduced-motion: reduce/);
  assert.match(agentIconSource, /useAgentStore\(\(state\) => state\.isWorking\)/);
  assert.match(agentIconSource, /isWorking \? "working" : "idle"/);
  assert.match(agentIconSource, /#7098C6/);
  assert.match(agentIconSource, /#F9D2A2/);
  assert.ok(
    agentIconSource.indexOf('data-agent-mark-layer="ribbons"') <
      agentIconSource.indexOf('data-agent-mark-layer="frame"'),
  );
  assert.ok(
    agentIconSource.indexOf('data-agent-mark-layer="frame"') <
      agentIconSource.indexOf('data-agent-mark-layer="circle"'),
  );
  assert.match(enLocale, /workingLabel: "Agent thinking…"/);
  assert.match(zhLocale, /workingLabel: "Agent 思考中…"/);
  assert.doesNotMatch(panelSource, /SpinnerGapIcon/);
  assert.doesNotMatch(panelContentSource, /SpinnerGapIcon/);
  assert.match(controlsSource, /chat\.stopGeneration/);
  assert.match(contentSource, /chat\.retryAction/);
  assert.match(contentSource, /chat\.errorStateLabel/);
  // A failed action must offer a real retry or a payment CTA, never a draft-writing stub.
  assert.match(contentSource, /<ActionStatusCard[^>]*onRetry=\{onRetry\}/);
  assert.match(contentSource, /getAgentActionFailureCta/);
  assert.doesNotMatch(contentSource, /setComposerDraft/);
});

test("chat panel content renders Agent Runtime v2 event cards when a run is active", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");

  assert.match(source, /import \{ AgentEventCards \} from "\.\/agent-event-cards"/);
  assert.match(source, /activeRunId/);
  assert.match(source, /agentEventsByRunId/);
  assert.match(source, /<AgentEventCards[\s\S]*events=\{visibleAgentEvents\}/);
  assert.doesNotMatch(source, /useAgentStore\.subscribe/);
});

test("chat panel does not append runtime events after persisted messages", () => {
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

  assert.deepEqual(getVisibleAgentEvents([textEvent, toolCallEvent, toolEvent], true), []);
  assert.deepEqual(getVisibleAgentEvents([textEvent, toolCallEvent], true), []);
  assert.deepEqual(getVisibleAgentEvents([textEvent, toolCallEvent], false), [textEvent]);
});

test("completed canvas inspection cannot trail a newer direct-generation turn", () => {
  const readCanvasSuccess = {
    id: "event-read-canvas",
    runId: "run-agent",
    createdAt: "2026-08-31T10:00:00.000Z",
    type: "tool_status",
    payload: {
      toolCallId: "tool-read-canvas",
      toolName: "read_canvas",
      status: "success",
    },
  } satisfies AgentEvent;

  assert.deepEqual(getVisibleAgentEvents([readCanvasSuccess], true), []);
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
      url: "https://cdn.berryon.ai/result.webp",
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
  assert.match(source, /<MediaPlaceholder/);
  assert.match(source, /frameWidth="100%"/);
  assert.doesNotMatch(source, /animate-pulse bg-\[linear-gradient/);
  assert.match(source, /object-contain/);
  assert.match(source, /TaskResultPreviewDialog/);
  assert.match(source, /downloadTaskResult/);
});

test("chat panel hydrates Agent Runtime v2 events when a project is open", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");

  assert.match(source, /import \{ useAgentEvents \} from "@\/hooks\/use-agent-events"/);
  assert.match(source, /useAgentEvents\(isActiveOwner \?.*projectId.*: undefined, userId\)/);
});

test("chat panel releases tldraw focus and keeps clipboard events inside chat", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );
  const composerEditorSource = readFileSync(
    resolve(import.meta.dirname, "chat-composer-editor.tsx"),
    "utf8",
  );
  const canvasSource = readFileSync(resolve(import.meta.dirname, "tldraw-canvas.tsx"), "utf8");
  const focusSource = readFileSync(
    resolve(import.meta.dirname, "../../lib/canvas-shape-focus.ts"),
    "utf8",
  );
  const resultImageSource = readFileSync(
    resolve(import.meta.dirname, "generation-task-result-image.tsx"),
    "utf8",
  );

  assert.match(source, /editorRef\?\.blur\(\)/);
  assert.match(source, /onCopy=\{stopPanelEventPropagation\}/);
  assert.match(source, /onCut=\{stopPanelEventPropagation\}/);
  assert.match(source, /onPaste=\{stopPanelEventPropagation\}/);
  assert.match(source, /onDragStart=\{stopPanelEventPropagation\}/);
  assert.doesNotMatch(composerSource, /composerEditorRef\.current\?\.focus\("end"\)/);
  assert.match(composerSource, /insertReferences\(\[reference\], false\)/);
  assert.match(
    composerSource,
    /directClearedRevision = draftRevisionRef\.current;\s*canvasEditor\.focus\(\)/,
  );
  assert.match(composerEditorSource, /if \(focus\) focusComposerEditor\(editor\)/);
  assert.match(canvasSource, /editor\.focus\(\)/);
  assert.match(focusSource, /editor\.focus\(\)/);
  assert.match(
    resultImageSource,
    /requestComposerReference\(shapeId\);\s*selectAndFocusCanvasShape\(editor, shapeId as TLShapeId\)/,
  );
});

test("chat panel mode-aware empty state keeps Product Skills out of starter scenarios", () => {
  const contentSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-content.tsx"),
    "utf8",
  );

  assert.match(contentSource, /CHAT_MODE_CONTENT/);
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

test("direct generation releases locks without restoring over accepted requests or newer drafts", async () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");
  const marker = 'async (intent: ComposerSubmitIntent = "queue") => {';
  const start = source.indexOf(marker);
  assert.ok(start > 0);
  const body = source
    .slice(start + marker.length, source.indexOf("\n    },\n    [", start))
    .replace("let directClearedRevision: number | null = null", "let directClearedRevision = null");
  for (const outcome of [
    "throw",
    "rejected",
    "accepted-cleanup-error",
    "newer-draft",
    "sketch-error",
  ]) {
    const snapshot = serializeComposerDocument({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "prompt" }] }],
    });
    const submittingRef = { current: false };
    const draftRevisionRef = { current: 0 };
    const submitted: unknown[] = [];
    const restored: unknown[] = [];
    const submitting: boolean[] = [];
    let cleared = false;
    let cleanupAttempted = false;
    const handleSend = runInNewContext(`async () => {${body}\n}`, {
      intent: "queue",
      submittingRef,
      draftRevisionRef,
      captureSequenceRef: { current: 0 },
      canClearCapturedDraft,
      isSessionPending: false,
      session: { user: { id: "user" } },
      promptFirstPurchase: async () => false,
      extractGenerationPrompt: () => "prompt",
      referenceLimit: 4,
      directVideoInputMode: "reference",
      commitCanvasReferences() {},
      captureCanvasSelectionRef: { current: false },
      composerDisabled: false,
      projectId: "project",
      canvasEditor: { focus() {} },
      composerEditorRef: {
        current: {
          confirmPending: () => snapshot,
          clear() {
            cleared = true;
            draftRevisionRef.current += 1;
          },
          restore: (value: unknown) => restored.push(value),
        },
      },
      hasComposerContent: () => true,
      resolveSketchComposerReferences: async () => {
        if (outcome === "sketch-error") throw new Error("snapshot unavailable");
        return snapshot;
      },
      useAIStore: { getState: () => ({ projectId: "project" }) },
      useAgentStore: { getState: () => ({ getChatGenerationOverrides: () => ({}) }) },
      chatComposerMode: "generate-image",
      setIsSubmitting: (value: boolean) => submitting.push(value),
      handleDirectGenerationSend: async (value: unknown) => {
        submitted.push(value);
        if (outcome === "throw") throw new Error("canvas context unavailable");
        if (outcome === "newer-draft") draftRevisionRef.current += 1;
        return outcome === "accepted-cleanup-error";
      },
      activeMoodboardId: null,
      readPendingGenerationDraft: () => null,
      discardPendingGenerationDraft() {},
      queryClient: {
        invalidateQueries() {
          cleanupAttempted = true;
          throw new Error("cleanup failed");
        },
      },
      agentEventKeys: { detail: () => [] },
      toast: { error() {} },
      t: (key: string) => key,
    });
    await handleSend();
    assert.equal(submittingRef.current, false);
    assert.deepEqual(submitting, [true, false]);
    assert.equal(cleared, outcome !== "sketch-error");
    assert.deepEqual(submitted, outcome === "sketch-error" ? [] : [snapshot]);
    assert.equal(cleanupAttempted, outcome === "accepted-cleanup-error");
    assert.deepEqual(restored, outcome === "throw" || outcome === "rejected" ? [snapshot] : []);
  }
});
