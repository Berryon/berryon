import type { AgentMessageSegment } from "@repo/shared";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns } from "../../db/schema";

interface PersistedMessageInput {
  text: string;
  content: AgentMessageSegment[];
}

interface StartAgentRunInput {
  projectId: string;
  userId: string;
  model: string;
  selectedSkillId: string | null;
  userMessage: PersistedMessageInput;
  assistantCompletion?: PersistedMessageInput;
}

export async function startAgentRun(input: StartAgentRunInput) {
  const userMessageCreatedAt = new Date();
  const assistantMessageCreatedAt = new Date(userMessageCreatedAt.getTime() + 1);

  return db.transaction(async (tx) => {
    const [userMessage] = await tx
      .insert(agentMessages)
      .values({
        projectId: input.projectId,
        userId: input.userId,
        role: "user",
        content: input.userMessage.content,
        createdAt: userMessageCreatedAt,
      })
      .returning({ id: agentMessages.id });

    let assistantMessageId: string | null = null;
    if (input.assistantCompletion) {
      const [assistantMessage] = await tx
        .insert(agentMessages)
        .values({
          projectId: input.projectId,
          userId: input.userId,
          role: "assistant",
          content: input.assistantCompletion.content,
          createdAt: assistantMessageCreatedAt,
        })
        .returning({ id: agentMessages.id });
      assistantMessageId = assistantMessage.id;
    }

    const [agentRun] = await tx
      .insert(agentRuns)
      .values({
        projectId: input.projectId,
        userId: input.userId,
        status: input.assistantCompletion ? "completed" : "running",
        userMessageId: userMessage.id,
        assistantMessageId,
        selectedSkillId: input.selectedSkillId,
        model: input.model,
      })
      .returning({ id: agentRuns.id });

    await tx.insert(agentEvents).values([
      {
        runId: agentRun.id,
        projectId: input.projectId,
        userId: input.userId,
        type: "text_segment",
        payload: { role: "user", text: input.userMessage.text },
        createdAt: userMessageCreatedAt,
      },
      ...(input.assistantCompletion
        ? [
            {
              runId: agentRun.id,
              projectId: input.projectId,
              userId: input.userId,
              type: "text_segment" as const,
              payload: { role: "assistant" as const, text: input.assistantCompletion.text },
              createdAt: assistantMessageCreatedAt,
            },
          ]
        : []),
    ]);

    return { runId: agentRun.id, userMessageId: userMessage.id };
  });
}
