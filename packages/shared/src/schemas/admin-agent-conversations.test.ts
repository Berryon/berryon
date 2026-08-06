import { describe, expect, it } from "vitest";
import {
  ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH,
  adminAgentConversationDetailInputSchema,
  adminAgentConversationDetailSchema,
  adminAgentConversationListInputSchema,
  adminAgentConversationListResponseSchema,
  adminAgentConversationProjectDetailInputSchema,
  adminAgentConversationProjectDetailSchema,
  adminAgentConversationProjectListResponseSchema,
  adminAgentConversationStatusSchema,
} from "./admin-agent-conversations";
import { agentRunStatusSchema } from "./agent";

const runId = "11111111-1111-4111-8111-111111111111";
const projectId = "22222222-2222-4222-8222-222222222222";
const userMessageId = "33333333-3333-4333-8333-333333333333";
const assistantMessageId = "44444444-4444-4444-8444-444444444444";

const summary = {
  id: runId,
  status: "completed",
  model: "claude-sonnet-4-5",
  selectedSkillId: null,
  createdAt: "2026-07-21T01:00:00.000Z",
  updatedAt: "2026-07-21T01:00:02.000Z",
  durationMs: 2_000,
  user: {
    id: "user-1",
    name: "Ada Lovelace",
    email: "ada@example.com",
  },
  project: {
    id: projectId,
    name: "Launch concepts",
    deletedAt: null,
  },
  userMessagePreview: "Create a launch concept",
  turnCount: 1,
  anomalyCount: 0,
  toolNames: ["generate_image"],
  tokenUsage: {
    inputTokens: 120,
    outputTokens: 40,
    cacheCreationInputTokens: 10,
    cacheReadInputTokens: 20,
  },
  hasError: false,
  errorMessage: null,
} as const;

describe("admin Agent conversation inputs", () => {
  it("reuses the canonical Agent Run status schema", () => {
    expect(adminAgentConversationStatusSchema).toBe(agentRunStatusSchema);
  });

  it("defaults list pagination and trims optional filters", () => {
    expect(
      adminAgentConversationListInputSchema.parse({
        search: "  Ada  ",
        status: " completed ",
        model: "  sonnet  ",
        from: " 2026-07-01T00:00:00.000Z ",
        to: " 2026-07-31T23:59:59.000Z ",
      }),
    ).toEqual({
      page: 1,
      limit: 20,
      search: "Ada",
      status: "completed",
      model: "sonnet",
      from: "2026-07-01T00:00:00.000Z",
      to: "2026-07-31T23:59:59.000Z",
    });
  });

  it("enforces the maximum page size", () => {
    expect(adminAgentConversationListInputSchema.safeParse({ limit: 100 }).success).toBe(true);
    expect(adminAgentConversationListInputSchema.safeParse({ limit: 101 }).success).toBe(false);
  });

  it.each([
    "running",
    "completed",
    "failed",
    "cancelled",
    "limit_reached",
    "waiting_for_confirmation",
  ])("recognizes the %s status", (status) => {
    expect(adminAgentConversationStatusSchema.parse(status)).toBe(status);
  });

  it("rejects unknown statuses", () => {
    expect(adminAgentConversationStatusSchema.safeParse("queued").success).toBe(false);
  });

  it("requires the start date to be at or before the end date", () => {
    const result = adminAgentConversationListInputSchema.safeParse({
      from: "2026-07-22T00:00:00.000Z",
      to: "2026-07-21T00:00:00.000Z",
    });

    expect(result.success).toBe(false);
  });

  it("requires a Run UUID for detail reads", () => {
    expect(adminAgentConversationDetailInputSchema.parse({ runId })).toEqual({ runId });
    expect(adminAgentConversationDetailInputSchema.safeParse({ runId: "not-a-uuid" }).success).toBe(
      false,
    );
  });
});

describe("admin Agent conversation response contracts", () => {
  it("exports the Admin list preview length limit", () => {
    expect(ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH).toBe(500);
  });

  it.each(["userMessagePreview", "errorMessage"] as const)(
    "rejects an over-limit %s in list summaries",
    (field) => {
      const overLimitPreview = "x".repeat(501);

      expect(
        adminAgentConversationListResponseSchema.safeParse({
          runs: [{ ...summary, [field]: overLimitPreview }],
          pagination: { page: 1, limit: 20, total: 1 },
        }).success,
      ).toBe(false);
    },
  );

  it("accepts a provider-neutral paginated Run summary", () => {
    const parsed = adminAgentConversationListResponseSchema.parse({
      runs: [summary],
      pagination: { page: 1, limit: 20, total: 1 },
    });

    expect(parsed.runs[0]).toEqual(summary);
    expect(parsed.pagination).toEqual({ page: 1, limit: 20, total: 1 });
  });

  it("keeps assistant content out of list summaries", () => {
    const parsed = adminAgentConversationListResponseSchema.parse({
      runs: [{ ...summary, assistantMessagePreview: "Detail-only answer" }],
      pagination: { page: 1, limit: 20, total: 1 },
    });

    expect(parsed.runs[0]).not.toHaveProperty("assistantMessagePreview");
  });

  it("accepts linked messages plus ordered event and provider-step detail", () => {
    const detail = {
      run: summary,
      userMessage: {
        id: userMessageId,
        role: "user",
        content: [{ type: "text", content: "Create a launch concept" }],
        createdAt: "2026-07-21T01:00:00.000Z",
      },
      assistantMessage: {
        id: assistantMessageId,
        role: "assistant",
        content: [{ type: "text", content: "Here is a direction." }],
        createdAt: "2026-07-21T01:00:02.000Z",
      },
      requestSnapshot: null,
      generationTasks: [],
      events: [
        {
          id: "55555555-5555-4555-8555-555555555555",
          runId,
          sequence: 1,
          type: "tool_call",
          payload: {
            toolCallId: "tool-1",
            toolName: "generate_image",
            input: { prompt: "A studio product shot" },
          },
          createdAt: "2026-07-21T01:00:01.000Z",
        },
      ],
      steps: [
        {
          id: "66666666-6666-4666-8666-666666666666",
          runId,
          turnIndex: 0,
          provider: "anthropic",
          model: "claude-sonnet-4-5",
          requestHash: "sha256:example",
          responseContent: [{ type: "text", text: "Here is a direction." }],
          stopReason: "end_turn",
          usage: { input_tokens: 120, output_tokens: 40 },
          createdAt: "2026-07-21T01:00:02.000Z",
        },
      ],
    };

    expect(adminAgentConversationDetailSchema.parse(detail)).toEqual(detail);
  });

  it("requires unique tool names on summaries", () => {
    expect(
      adminAgentConversationListResponseSchema.safeParse({
        runs: [{ ...summary, toolNames: ["generate_image", "generate_image"] }],
        pagination: { page: 1, limit: 20, total: 1 },
      }).success,
    ).toBe(false);
  });

  it("accepts tool filters and project grouping contracts", () => {
    const listInput = adminAgentConversationListInputSchema.parse({ toolFilter: "no_tools" });
    expect(listInput.toolFilter).toBe("no_tools");
    expect(
      adminAgentConversationListInputSchema.safeParse({ toolFilter: "search_assets" }).success,
    ).toBe(false);

    const projectSummary = {
      projectId,
      name: "Launch concepts",
      deletedAt: null,
      user: { id: "user-1", name: "Ada", email: "ada@example.com" },
      conversationTurnCount: 3,
      latestUserMessagePreview: "Create a launch concept",
      attentionCount: 1,
      lastActivityAt: "2026-07-21T01:00:00.000Z",
      latestTurnStatus: "completed",
    };
    const projectList = {
      projects: [projectSummary],
      pagination: { page: 1, limit: 20, total: 1 },
    };
    const parsed = adminAgentConversationProjectListResponseSchema.parse(projectList);
    expect(parsed.projects[0]).toEqual(projectSummary);

    const projectDetail = {
      project: { id: projectId, name: "Launch concepts", deletedAt: null },
      user: { id: "user-1", name: "Ada", email: "ada@example.com" },
      runs: [summary],
      messages: [
        {
          id: userMessageId,
          role: "user",
          content: [{ type: "text", content: "Create a launch concept" }],
          createdAt: "2026-07-21T01:00:00.000Z",
          runId,
        },
      ],
    };
    expect(adminAgentConversationProjectDetailSchema.parse(projectDetail)).toEqual(projectDetail);

    expect(
      adminAgentConversationProjectDetailInputSchema.parse({
        projectId,
        toolFilter: "no_tools",
      }),
    ).toEqual({ projectId, toolFilter: "no_tools" });
  });
});
