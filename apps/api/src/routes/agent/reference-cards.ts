import { type ReferenceCard, saveReferenceCardSchema } from "@repo/shared";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "../../db";
import { aiImages, projectAgentFiles as files, mediaUploads, projects } from "../../db/schema";
import { assertMediaResourceAccess, mediaResourceKey } from "../../lib/media-resource-access";
import { resolveImageReference } from "./image-reference-sizing";
import { fileName } from "./project-files";
import type { AgentToolHandler, EmitActionContext } from "./tool-execution";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function readReferenceCopy(
  projectId: string,
  userId: string,
  ids: string[],
  reader: Pick<typeof db, "select"> = db,
) {
  const rows = await reader
    .select({ card: files.content })
    .from(files)
    .innerJoin(projects, eq(projects.id, files.projectId))
    .where(
      and(
        eq(files.projectId, projectId),
        eq(projects.userId, userId),
        isNull(projects.deletedAt),
        eq(files.kind, "reference_card"),
        inArray(
          files.path,
          ids.map((id) => `/references/${fileName(id)}.md`),
        ),
      ),
    );
  return rows.flatMap(({ card }) =>
    card.source === "user_stated" && card.role !== "negative"
      ? [
          JSON.stringify({
            describes: card.what,
            intendedUse: card.use,
            avoid: card.avoid,
            role: card.role,
          }),
        ]
      : [],
  );
}

export async function writeReferenceCard(
  tx: Transaction,
  ctx: Pick<EmitActionContext, "projectId" | "userId" | "runId">,
  key: string,
  card: ReferenceCard,
  expectedRevision?: number,
) {
  const { projectId, userId, runId } = ctx;
  const [project] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId), isNull(projects.deletedAt)))
    .for("share");
  if (!project) return { error: "Project unavailable." };

  // Some generated and uploaded object keys carry no project ID in their path.
  for (const table of [aiImages, mediaUploads]) {
    const [foreign] = await tx
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.r2Key, key), ne(table.projectId, projectId)))
      .limit(1);
    if (foreign) return { error: "Reference unavailable in this project." };
  }
  const path = `/references/${fileName(card.referenceId)}.md`;
  const scope = and(
    eq(files.projectId, projectId),
    eq(files.path, path),
    eq(files.kind, "reference_card"),
  );
  const [saved] =
    expectedRevision === undefined
      ? await tx
          .insert(files)
          .values({ projectId, path, kind: "reference_card", content: card, createdByRunId: runId })
          .onConflictDoNothing()
          .returning({ revision: files.revision })
      : await tx
          .update(files)
          .set({ content: card, revision: sql`${files.revision} + 1`, updatedAt: sql`now()` })
          .where(and(scope, eq(files.revision, expectedRevision)))
          .returning({ revision: files.revision });
  if (saved) return { path, revision: saved.revision };
  const [current] = await tx.select({ revision: files.revision }).from(files).where(scope);
  return current
    ? {
        error: `Revision conflict. Current revision is ${current.revision}. Read the card before updating.`,
        currentRevision: current.revision,
      }
    : { error: "Reference card does not exist. Omit expectedRevision to create it." };
}

export const handleSaveReferenceCard: AgentToolHandler = async (tool, _stream, ctx) => {
  const { expectedRevision, ...card } = saveReferenceCardSchema.parse(tool.input);
  let result: Awaited<ReturnType<typeof writeReferenceCard>>;
  try {
    const reference = resolveImageReference(card.referenceId, ctx);
    await assertMediaResourceAccess(ctx.userId, [reference.url]);
    const key = mediaResourceKey(reference.url);
    result = await db.transaction((tx) => writeReferenceCard(tx, ctx, key, card, expectedRevision));
  } catch {
    result = {
      error:
        "Reference card could not be saved. Check the project and its available image references.",
    };
  }
  ctx.toolResultTexts.push({ toolCallId: tool.toolUseId, text: JSON.stringify(result) });
  return result.error
    ? { status: "error", error: result.error }
    : { status: "success", resultSummary: result };
};
