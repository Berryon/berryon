import assert from "node:assert/strict";
import test from "node:test";
import type {
  AdminAgentConversationDetail,
  AdminAgentConversationEvent,
  AdminAgentConversationMessage,
  AdminAgentConversationProjectDetail,
  AdminAgentConversationStep,
  AgentRunStatus,
} from "@repo/shared";
import { createInstance } from "i18next";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { admin } from "../../locales/en/admin";
import { AgentConversationMessageContent } from "./agent-conversation-message-content";
import { AgentRunProcessView } from "./agent-run-process-view";

const modulePath = "./agent-conversation-format";

type FormatModule = {
  buildConversationTranscript: (detail: AdminAgentConversationDetail) => Array<{
    id: string;
    role: "user" | "assistant";
    source: "linked_message" | "event_fallback";
    content: AdminAgentConversationMessage["content"];
  }>;
  buildConversationTimeline: (
    events: AdminAgentConversationEvent[],
    steps: AdminAgentConversationStep[],
  ) => Array<{ kind: "event" | "step"; id: string; createdAt: string }>;
  buildProjectConversationTurns: (
    detail: AdminAgentConversationProjectDetail,
    includeUnlinkedMessages: boolean,
  ) => Array<{
    id: string;
    run: { id: string } | null;
    messages: Array<{ id: string }>;
    inferredMessageIds: string[];
  }>;
  getPromptPreview: (
    content: AdminAgentConversationMessage["content"] | null | undefined,
    maxLength?: number,
  ) => string | null;
  getAgentRunStatusVariant: (status: AgentRunStatus) => "destructive" | "secondary" | "outline";
  formatAgentDuration: (durationMs: number) => string;
  serializeSanitizedAgentConversationDetail: (detail: AdminAgentConversationDetail) => {
    content: string;
    filename: string;
  };
};

async function loadFormatModule(): Promise<FormatModule | null> {
  return import(modulePath).catch(() => null) as Promise<FormatModule | null>;
}

const RUN_ID = "11111111-1111-4111-8111-111111111111";
const USER_MESSAGE_ID = "22222222-2222-4222-8222-222222222222";
const ASSISTANT_MESSAGE_ID = "33333333-3333-4333-8333-333333333333";

function message(
  id: string,
  role: "user" | "assistant",
  text: string,
  createdAt: string,
): AdminAgentConversationMessage {
  return { id, role, createdAt, content: [{ type: "text", content: text }] };
}

function textEvent(
  id: string,
  text: string,
  createdAt: string,
  role?: "user" | "assistant" | "system",
): AdminAgentConversationEvent {
  return {
    id,
    runId: RUN_ID,
    sequence: Number(id.at(-1)) || 1,
    type: "text_segment",
    payload: { text, ...(role ? { role } : {}) },
    createdAt,
  };
}

function step(id: string, createdAt: string, turnIndex: number): AdminAgentConversationStep {
  return {
    id,
    runId: RUN_ID,
    turnIndex,
    provider: "anthropic",
    model: "claude-test",
    requestHash: null,
    responseContent: { type: "message" },
    stopReason: "end_turn",
    usage: { input_tokens: 4, output_tokens: 2 },
    createdAt,
  };
}

function detail(
  overrides: Partial<AdminAgentConversationDetail> = {},
): AdminAgentConversationDetail {
  return {
    requestSnapshot: null,
    run: {
      id: RUN_ID,
      status: "completed",
      model: "claude-test",
      selectedSkillId: null,
      createdAt: "2026-07-21T01:00:00.000Z",
      updatedAt: "2026-07-21T01:00:02.000Z",
      durationMs: 2000,
      user: { id: "user-1", name: "Private Name", email: "private@example.com" },
      project: {
        id: "44444444-4444-4444-8444-444444444444",
        name: "Private Project",
        deletedAt: null,
      },
      userMessagePreview: "Create a quiet poster",
      turnCount: 1,
      anomalyCount: 0,
      toolNames: [],
      tokenUsage: {
        inputTokens: 4,
        outputTokens: 2,
        cacheCreationInputTokens: 0,
        cacheReadInputTokens: 0,
      },
      hasError: false,
      errorMessage: null,
    },
    userMessage: message(
      USER_MESSAGE_ID,
      "user",
      "Create a quiet poster",
      "2026-07-21T01:00:00.000Z",
    ),
    assistantMessage: message(
      ASSISTANT_MESSAGE_ID,
      "assistant",
      "Done",
      "2026-07-21T01:00:02.000Z",
    ),
    generationTasks: [],
    events: [],
    steps: [],
    ...overrides,
  };
}

test("conversation transcript includes applied follow-ups once before the final response", async () => {
  const format = await loadFormatModule();
  assert.ok(format);
  const event: AdminAgentConversationEvent = {
    id: "steer-event",
    runId: RUN_ID,
    sequence: 2,
    type: "steering_applied",
    createdAt: "2026-07-21T01:00:01.000Z",
    payload: {
      inputId: "input-1",
      clientSubmissionId: "submission-1",
      userMessageId: "steer-message",
      stepIndex: 1,
      content: [{ type: "text", content: "Use blue" }],
      createdAt: "2026-07-21T01:00:01.000Z",
    },
  };
  const transcript = format.buildConversationTranscript(detail({ events: [event, event] }));
  assert.deepEqual(
    transcript.map((entry) => entry.id),
    [USER_MESSAGE_ID, "steer-message", ASSISTANT_MESSAGE_ID],
  );
  assert.equal(transcript[1].role, "user");
  assert.deepEqual(transcript[1].content, event.payload.content);
});

test("Agent Run status variants preserve failure and in-progress emphasis", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  const statuses: AgentRunStatus[] = [
    "running",
    "awaiting_input",
    "completed",
    "failed",
    "cancelled",
    "limit_reached",
  ];

  assert.deepEqual(
    statuses.map((status) => [status, format.getAgentRunStatusVariant(status)]),
    [
      ["running", "secondary"],
      ["awaiting_input", "secondary"],
      ["completed", "outline"],
      ["failed", "destructive"],
      ["cancelled", "outline"],
      ["limit_reached", "secondary"],
    ],
  );
});

test("Agent admin shows each question state in stored messages and the timeline", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { admin } } });

  const states = [
    ["pending", "Awaiting answer"],
    ["answered", "Answered"],
    ["cancelled", "Cancelled"],
  ] as const;
  for (const [status, label] of states) {
    const question = {
      id: "question-id",
      runId: RUN_ID,
      toolCallId: "ask-1",
      question: { kind: "text" as const, prompt: "Which layout?" },
      status,
      ...(status === "answered" ? { answer: "Portrait" } : {}),
    };
    const event: AdminAgentConversationEvent = {
      id: "question-event",
      runId: RUN_ID,
      sequence: 1,
      type: "question",
      createdAt: "2026-07-21T01:00:01.000Z",
      payload: { question, assistantMessageId: ASSISTANT_MESSAGE_ID },
    };
    const html = (component: ReactElement) =>
      renderToStaticMarkup(createElement(I18nextProvider, { i18n }, component));
    const message = html(
      createElement(AgentConversationMessageContent, { content: [{ type: "question", question }] }),
    );
    const timeline = html(
      createElement(AgentRunProcessView, {
        items: [{ kind: "event", id: event.id, createdAt: event.createdAt, record: event }],
        language: "en",
      }),
    );
    for (const markup of [message, timeline]) {
      assert.match(markup, /Which layout\?/);
      assert.ok(markup.includes(label));
    }
  }
});

test("Agent durations stay compact and human-readable", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  assert.equal(format.formatAgentDuration(480), "480ms");
  assert.equal(format.formatAgentDuration(3_678), "3.7s");
  assert.equal(format.formatAgentDuration(72_000), "1m 12s");
});

test("project messages are grouped under their run and ordered as conversation turns", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  const firstRun = detail().run;
  const secondRun = {
    ...firstRun,
    id: "66666666-6666-4666-8666-666666666666",
    createdAt: "2026-07-21T02:00:00.000Z",
    updatedAt: "2026-07-21T02:00:02.000Z",
  };
  const projectDetail: AdminAgentConversationProjectDetail = {
    project: firstRun.project,
    user: firstRun.user,
    runs: [secondRun, firstRun],
    messages: [
      {
        ...message(USER_MESSAGE_ID, "user", "Create a quiet poster", "2026-07-21T01:00:00.000Z"),
        runId: firstRun.id,
      },
      {
        ...message(ASSISTANT_MESSAGE_ID, "assistant", "Done", "2026-07-21T01:00:02.000Z"),
        runId: null,
      },
      {
        ...message(
          "77777777-7777-4777-8777-777777777777",
          "user",
          "Continue",
          "2026-07-21T02:00:00.000Z",
        ),
        runId: secondRun.id,
      },
    ],
  };

  const turns = format.buildProjectConversationTurns(projectDetail, true);

  assert.deepEqual(
    turns.map((turn) => ({
      runId: turn.run?.id ?? null,
      messageIds: turn.messages.map((entry) => entry.id),
      inferredMessageIds: turn.inferredMessageIds,
    })),
    [
      {
        runId: firstRun.id,
        messageIds: [USER_MESSAGE_ID, ASSISTANT_MESSAGE_ID],
        inferredMessageIds: [ASSISTANT_MESSAGE_ID],
      },
      {
        runId: secondRun.id,
        messageIds: ["77777777-7777-4777-8777-777777777777"],
        inferredMessageIds: [],
      },
    ],
  );
});

test("unlinked project messages remain visible only in the complete conversation view", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  const run = detail().run;
  const unlinkedMessage = {
    ...message(
      "88888888-8888-4888-8888-888888888888",
      "user",
      "Legacy message",
      "2026-07-21T00:00:00.000Z",
    ),
    runId: null,
  };
  const projectDetail: AdminAgentConversationProjectDetail = {
    project: run.project,
    user: run.user,
    runs: [run],
    messages: [unlinkedMessage],
  };

  const completeTurns = format.buildProjectConversationTurns(projectDetail, true);
  const filteredTurns = format.buildProjectConversationTurns(projectDetail, false);

  assert.equal(completeTurns[0]?.run, null);
  assert.deepEqual(
    completeTurns[0]?.messages.map((entry) => entry.id),
    [unlinkedMessage.id],
  );
  assert.equal(
    filteredTurns.some((turn) => turn.run === null),
    false,
  );
});

test("linked messages form the transcript without duplicating assistant events", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  const transcript = format.buildConversationTranscript(
    detail({
      events: [
        textEvent(
          "55555555-5555-4555-8555-555555555555",
          "streamed duplicate",
          "2026-07-21T01:00:01.000Z",
          "assistant",
        ),
      ],
    }),
  );

  assert.deepEqual(
    transcript.map((entry) => ({ role: entry.role, source: entry.source, content: entry.content })),
    [
      {
        role: "user",
        source: "linked_message",
        content: [{ type: "text", content: "Create a quiet poster" }],
      },
      {
        role: "assistant",
        source: "linked_message",
        content: [{ type: "text", content: "Done" }],
      },
    ],
  );
});

test("historical transcript falls back only to explicitly assistant text events", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  const transcript = format.buildConversationTranscript(
    detail({
      assistantMessage: null,
      events: [
        textEvent(
          "66666666-6666-4666-8666-666666666661",
          "first",
          "2026-07-21T01:00:01.000Z",
          "assistant",
        ),
        textEvent(
          "66666666-6666-4666-8666-666666666662",
          "must not be guessed",
          "2026-07-21T01:00:01.100Z",
        ),
        textEvent(
          "66666666-6666-4666-8666-666666666663",
          "user echo",
          "2026-07-21T01:00:01.200Z",
          "user",
        ),
        textEvent(
          "66666666-6666-4666-8666-666666666664",
          "second",
          "2026-07-21T01:00:01.300Z",
          "assistant",
        ),
      ],
    }),
  );

  assert.equal(transcript.length, 2);
  assert.equal(transcript[1]?.source, "event_fallback");
  assert.deepEqual(transcript[1]?.content, [
    { type: "text", content: "first" },
    { type: "text", content: "second" },
  ]);
});

test("timeline merge is stable, chronological, and preserves every record", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  const sameTime = "2026-07-21T01:00:01.000Z";
  const events = [
    textEvent("77777777-7777-4777-8777-777777777771", "one", sameTime, "assistant"),
    textEvent("77777777-7777-4777-8777-777777777772", "two", sameTime, "assistant"),
    textEvent(
      "77777777-7777-4777-8777-777777777773",
      "later",
      "2026-07-21T01:00:03.000Z",
      "assistant",
    ),
  ];
  const steps = [
    step("88888888-8888-4888-8888-888888888881", sameTime, 0),
    step("88888888-8888-4888-8888-888888888882", "2026-07-21T01:00:02.000Z", 1),
  ];

  const timeline = format.buildConversationTimeline(events, steps);

  assert.deepEqual(
    timeline.map(({ kind, id }) => `${kind}:${id}`),
    [
      `event:${events[0]?.id}`,
      `event:${events[1]?.id}`,
      `step:${steps[0]?.id}`,
      `step:${steps[1]?.id}`,
      `event:${events[2]?.id}`,
    ],
  );
  assert.equal(timeline.length, events.length + steps.length);
});

test("prompt preview extracts text, collapses whitespace, and truncates", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  const preview = format.getPromptPreview(
    [
      { type: "references", items: [{ id: "ref-1", source: "attached", label: "Secret" }] },
      { type: "text", content: "  Make\n\tthis   poster " },
      { type: "text", content: " feel calm and precise  " },
    ],
    28,
  );

  assert.equal(preview, "Make this poster feel calm…");
  assert.equal(
    format.getPromptPreview([
      { type: "action", action: { type: "x", label: "x", status: "success" } },
    ]),
    null,
  );
});

test("sanitized JSON serialization is pretty, newline-terminated, and uses a PII-free filename", async () => {
  const format = await loadFormatModule();
  assert.ok(format, "agent conversation presentation helpers must exist");

  const serialized = format.serializeSanitizedAgentConversationDetail(detail());

  assert.equal(serialized.content, `${JSON.stringify(detail(), null, 2)}\n`);
  assert.equal(serialized.filename, `berryon-agent-run-${RUN_ID}.json`);
  assert.equal(serialized.content.endsWith("\n"), true);
  assert.doesNotMatch(serialized.filename, /Private|example\.com/i);
});
