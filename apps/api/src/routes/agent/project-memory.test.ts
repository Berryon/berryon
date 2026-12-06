import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentMessages } from "../../db/schema";
import type { AgentModelAdapter, AgentModelSessionRequest } from "../../lib/agent-model/types";
import { ProjectAgentMemoryRepository } from "../../lib/project-agent-memory-repository";
import { createTestProject, createTestUser } from "../../test/setup";
import { createMastraModel } from "./mastra-model";
import { prepareProjectMemory } from "./project-memory";

const compactedMemory = {
  summary: "A premium pet food campaign",
  decisions: ["Use restrained editorial photography"],
  constraints: ["Avoid cartoon styling"],
  openLoops: ["Choose the launch headline"],
};

describe("project memory preparation", () => {
  it("does not call the model before the history reaches the compaction threshold", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    await insertMessages(project.id, user.id, 2);
    const { adapter, createSession } = createMemoryAdapter(compactedMemory);

    const prepared = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      adapter,
    });

    expect(createSession).not.toHaveBeenCalled();
    expect(prepared.memory).toBeNull();
    expect(prepared.telemetry).toMatchObject({
      revision: 0,
      compactionAttempted: false,
      compactedMessageCount: 0,
    });
  });

  it("compacts the oldest batch without replaying structured task segments", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const messageIds = await insertMessages(project.id, user.id, 20, {
      firstUserText: "Remember the durable direction",
      assistantTaskId: "task-that-must-not-enter-memory",
    });
    const { adapter, requests } = createMemoryAdapter(compactedMemory);

    const prepared = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      adapter,
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].requiredToolName).toBe("update_project_memory");
    expect(requests[0].initialMessages[0].content).toContain("Remember the durable direction");
    expect(requests[0].initialMessages[0].content).not.toContain("task-that-must-not-enter-memory");
    expect(prepared.memory).toMatchObject({
      content: compactedMemory,
      revision: 1,
      updatedThroughMessageId: messageIds[7],
    });
    expect(prepared.telemetry).toMatchObject({
      compactionAttempted: true,
      compactionSucceeded: true,
      compactedMessageCount: 8,
    });
  });

  it("saves Mastra tool output with the shared batch cursor", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const ids = await insertMessages(project.id, user.id, 20, {
      firstUserText: `${"Detailed project brief. ".repeat(180)}Print the price as $24.90.`,
    });
    const memory = { ...compactedMemory, constraints: ["Print the price as $24.90."] };
    const fetchModel = vi.fn(async (_url: unknown, init?: RequestInit) => {
      expect(String(init?.body)).toContain("$24.90");
      return Response.json({
        id: "chat-memory",
        object: "chat.completion",
        created: 1,
        model: "fixture",
        choices: [
          {
            index: 0,
            finish_reason: "tool_calls",
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "call-memory",
                  type: "function",
                  function: { name: "update_project_memory", arguments: JSON.stringify(memory) },
                },
              ],
            },
          },
        ],
      });
    });
    const mastraModel = createMastraModel(
      "deepseek-v4-flash-vision",
      {
        OPENAI_API_KEY: "fixture",
        OPENAI_MODEL: "fixture",
        DEEPSEEK_MODEL: "",
        ANTHROPIC_MODEL: "",
      },
      { fetchModel },
    );
    const result = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      mastraModel,
    });
    expect(fetchModel).toHaveBeenCalledOnce();
    expect(result.memory).toMatchObject({
      content: memory,
      revision: 1,
      updatedThroughMessageId: ids[7],
    });
  });

  it("continues compaction after the persisted message cursor", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const messageIds = await insertMessages(project.id, user.id, 28);
    const { adapter } = createMemoryAdapter(compactedMemory);

    await prepareProjectMemory({ projectId: project.id, userId: user.id, adapter });
    const prepared = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      adapter,
    });

    expect(prepared.memory).toMatchObject({
      revision: 2,
      updatedThroughMessageId: messageIds[15],
    });
    expect(prepared.telemetry).toMatchObject({
      compactionSucceeded: true,
      compactedMessageCount: 8,
    });
  });

  it("keeps the previous memory when compaction fails", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    await insertMessages(project.id, user.id, 20);
    const repository = new ProjectAgentMemoryRepository(getDb());
    const existing = await repository.upsert({
      projectId: project.id,
      content: compactedMemory,
      updatedThroughMessageId: null,
      expectedRevision: 0,
    });
    const { adapter } = createMemoryAdapter(compactedMemory, new Error("provider unavailable"));

    const prepared = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      adapter,
      repository,
    });

    expect(prepared.memory).toMatchObject(existing ?? {});
    expect(prepared.telemetry).toMatchObject({
      revision: 1,
      compactionAttempted: true,
      compactionSucceeded: false,
      compactedMessageCount: 0,
    });
    expect(await repository.read(project.id)).toMatchObject(existing ?? {});
  });

  it("reads existing memory when no compaction model is supplied", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    await insertMessages(project.id, user.id, 20);
    const repository = new ProjectAgentMemoryRepository(getDb());
    const existing = await repository.upsert({
      projectId: project.id,
      content: compactedMemory,
      updatedThroughMessageId: null,
      expectedRevision: 0,
    });

    const prepared = await prepareProjectMemory({
      projectId: project.id,
      userId: user.id,
      repository,
    });

    expect(prepared.memory).toMatchObject(existing ?? {});
    expect(prepared.telemetry.compactionAttempted).toBe(false);
  });
});

function createMemoryAdapter(content: typeof compactedMemory, failure?: Error) {
  const requests: AgentModelSessionRequest[] = [];
  const createSession = vi.fn((request: AgentModelSessionRequest) => {
    requests.push(request);
    return {
      streamTurn: () => ({
        final: async () => {
          if (failure) throw failure;
          return {
            finishReason: "tool_calls" as const,
            providerFinishReason: "tool_use",
            toolCalls: [
              {
                toolCallId: "toolu_memory",
                name: "update_project_memory",
                input: content,
              },
            ],
            usage: null,
            requestHash: "m".repeat(64),
            timing: { firstChunkMs: null, totalMs: 1 },
          };
        },
        [Symbol.asyncIterator]: async function* () {},
      }),
    };
  });
  const adapter: AgentModelAdapter = {
    identity: { provider: "test", protocol: "test", model: "test-memory" },
    createSession,
  };
  return { adapter, createSession, requests };
}

async function insertMessages(
  projectId: string,
  userId: string,
  count: number,
  options: { firstUserText?: string; assistantTaskId?: string } = {},
) {
  const ids = Array.from({ length: count }, () => randomUUID());
  const startedAt = Date.now() - count * 1_000;
  await getDb()
    .insert(agentMessages)
    .values(
      ids.map((id, index) => {
        const role = index % 2 === 0 ? "user" : "assistant";
        let text = `${role} message ${index + 1}`;
        if (index === 0 && options.firstUserText) text = options.firstUserText;
        if (index === 1 && options.assistantTaskId) {
          text += `\n[Generation task ${options.assistantTaskId}] image status=queued`;
        }
        const content =
          index === 1 && options.assistantTaskId
            ? [
                { type: "text" as const, content: text },
                {
                  type: "generation_task" as const,
                  taskId: options.assistantTaskId,
                  mediaType: "image" as const,
                  status: "queued" as const,
                },
              ]
            : [{ type: "text" as const, content: text }];
        return {
          id,
          projectId,
          userId,
          role,
          content,
          createdAt: new Date(startedAt + index * 1_000),
        };
      }),
    );
  return ids;
}
