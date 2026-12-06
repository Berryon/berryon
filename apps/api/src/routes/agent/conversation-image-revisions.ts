import type { AgentContextInput } from "@repo/shared";
import { and, asc, desc, eq, isNull, lte, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  agentMessages,
  agentRunInputs,
  agentRuns,
  agentSteps,
  generationTasks as tasks,
} from "../../db/schema";
import { normalizeGenerationTaskResults } from "../../lib/generation-task-result-compat";
import { deriveImageRevisions, revisionMentions } from "./image-revisions";
import type { AgentReferenceCandidate } from "./prompt-messages";

/** Number user turns before joining tasks so text turns, retries, and multi-output runs retain their identity. */
export async function loadConversationImageRevisions(
  projectId: string,
  userId: string,
  canvas: AgentContextInput,
  reader: Pick<typeof db, "select"> = db,
) {
  const turns = reader
    .select({
      id: agentMessages.id,
      round:
        sql<number>`row_number() over (order by ${agentMessages.createdAt}, ${agentMessages.id})`
          .mapWith(Number)
          .as("round"),
    })
    .from(agentMessages)
    .where(
      and(
        eq(agentMessages.projectId, projectId),
        eq(agentMessages.userId, userId),
        eq(agentMessages.role, "user"),
      ),
    )
    .as("turns");
  // Steering adds real user turns within the same run. Match the persisted tool call to
  // its execution step so an earlier image keeps its round when another instruction arrives.
  const latestAppliedMessage = reader
    .select({ id: agentRunInputs.userMessageId })
    .from(agentRunInputs)
    .innerJoin(
      agentSteps,
      and(
        eq(agentSteps.runId, agentRunInputs.runId),
        lte(agentRunInputs.stepIndex, agentSteps.turnIndex),
        sql`(${agentSteps.responseContent} -> 'toolUseBlocks') @> jsonb_build_array(
        jsonb_build_object('toolUseId', ${tasks.requestPayload} #>> '{metadata,agent,toolCallId}')
      )`,
      ),
    )
    .where(and(eq(agentRunInputs.runId, agentRuns.id), eq(agentRunInputs.status, "applied")))
    .orderBy(desc(agentRunInputs.sequence))
    .limit(1);
  const rows = await reader
    .select({
      id: tasks.id,
      results: tasks.results,
      round: turns.round,
      intent: sql<string | null>`${tasks.requestPayload} #>> '{metadata,agentArtifact,intent}'`,
      requestedAspect: sql<string | null>`${tasks.requestPayload} #>> '{payload,aspectRatio}'`,
      editBaseUrl: sql<
        string | null
      >`${tasks.requestPayload} #>> '{metadata,agentArtifact,editBaseUrl}'`,
      referenceImages: sql<string[] | null>`${tasks.requestPayload} #> '{payload,referenceImages}'`,
      supersedes: sql<
        string[] | null
      >`${tasks.requestPayload} #> '{metadata,agentArtifact,supersedesShapeIds}'`,
    })
    .from(tasks)
    .innerJoin(
      agentRuns,
      and(
        eq(agentRuns.projectId, projectId),
        eq(agentRuns.userId, userId),
        sql`${agentRuns.id}::text = ${tasks.requestPayload} #>> '{metadata,agent,runId}'`,
      ),
    )
    .innerJoin(
      turns,
      eq(turns.id, sql`coalesce((${latestAppliedMessage}), ${agentRuns.userMessageId})`),
    )
    .where(
      and(
        eq(tasks.userId, userId),
        eq(tasks.projectId, projectId),
        eq(tasks.source, "agent"),
        eq(tasks.type, "image_generate"),
        eq(tasks.status, "succeeded"),
        isNull(tasks.deletedAt),
        sql`${tasks.requestPayload} ->> 'operation' = 'generate'`,
      ),
    )
    .orderBy(asc(turns.round), asc(tasks.createdAt), asc(tasks.id));
  const inputs = rows.flatMap((row) =>
    (normalizeGenerationTaskResults(row.results) ?? []).flatMap((result, outputIndex) =>
      result.mediaType === "image"
        ? [
            {
              intent: row.intent,
              width: result.width,
              requestedAspect: row.requestedAspect,
              height: result.height,
              url: result.url,
              round: row.round,
              editBaseUrl: row.editBaseUrl,
              referenceImages: row.referenceImages,
              supersedes: row.supersedes,
              id: `generation:${row.id}:${outputIndex + 1}`,
              outputIndex,
            },
          ]
        : [],
    ),
  );
  const revisions = deriveImageRevisions(inputs, canvas);
  return inputs.map((input) => ({
    id: input.id,
    url: input.url,
    revision: revisions.get(input.url)!,
    ...(input.intent && { intent: input.intent }),
  }));
}

export function withConversationRevisions(
  catalog: AgentReferenceCandidate[],
  revisions: Awaited<ReturnType<typeof loadConversationImageRevisions>>,
  canvas: AgentContextInput,
  message: string,
): AgentReferenceCandidate[] {
  const byUrl = new Map(revisions.map((image) => [image.url, image.revision]));
  const refs: AgentReferenceCandidate[] = catalog.map((ref) => ({
    ...ref,
    revision: byUrl.get(ref.url),
  }));
  const known = new Set(refs.map((ref) => ref.url));
  const live = new Set(canvas.shapes.map((shape) => shape.props?.assetUrl));
  const named = new Set(revisionMentions(message).map((item) => item.round));
  for (const image of revisions) {
    if (!known.has(image.url) && (live.has(image.url) || named.has(image.revision.round))) {
      refs.push({
        ...image,
        label: image.revision.alias,
        source: "generated_result",
        currentTurn: false,
      });
      known.add(image.url);
    }
  }
  return refs;
}
