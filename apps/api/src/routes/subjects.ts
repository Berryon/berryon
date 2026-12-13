import { zValidator } from "@hono/zod-validator";
import {
  createSubjectSchema,
  deleteSubjectSchema,
  listSubjectsSchema,
  type Subject,
  type SubjectRef,
  updateSubjectSchema,
} from "@repo/shared";
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { db } from "../db";
import { subjectRefs, subjects, user } from "../db/schema";
import { GenerationTaskSubmissionError } from "../lib/generation-task-service-helpers";
import { assertMediaResourceAccess } from "../lib/media-resource-access";
import { resolveMediaKeys, storeMediaKeys } from "../lib/media-storage-normalize";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";

type SubjectRow = typeof subjects.$inferSelect;
type SubjectRefRow = typeof subjectRefs.$inferSelect;

const MAX_SUBJECTS_PER_USER = 50;

function toSubjectRef(row: SubjectRefRow): SubjectRef {
  return {
    mediaId: row.mediaId,
    url: resolveMediaKeys(row).url,
    mediaType: row.mediaType as SubjectRef["mediaType"],
    ...(row.width !== null ? { width: row.width } : {}),
    ...(row.height !== null ? { height: row.height } : {}),
  };
}

function toSubject(row: SubjectRow, refs: readonly SubjectRefRow[]): Subject {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    refs: refs.map(toSubjectRef),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function groupSubjectRefs(rows: readonly SubjectRefRow[]) {
  const bySubject = new Map<string, SubjectRefRow[]>();
  for (const row of rows) {
    const refs = bySubject.get(row.subjectId) ?? [];
    refs.push(row);
    bySubject.set(row.subjectId, refs);
  }
  return bySubject;
}

async function validateRefs(c: Context, ownerId: string, refs?: SubjectRef[]) {
  if (!refs?.length) return;
  try {
    await assertMediaResourceAccess(
      ownerId,
      refs.map((ref) => ref.url),
    );
  } catch (error) {
    if (error instanceof GenerationTaskSubmissionError)
      return err(c, error.status, error.message, error.code);
    throw error;
  }
}

function subjectRefValues(subjectId: string, refs: readonly SubjectRef[]) {
  return refs.map((ref, sortOrder) => ({
    subjectId,
    mediaId: ref.mediaId,
    url: storeMediaKeys(ref).url,
    mediaType: ref.mediaType,
    width: ref.width ?? null,
    height: ref.height ?? null,
    sortOrder,
  }));
}

async function listSubjectRefs(query: Pick<typeof db, "select">, subjectIds: readonly string[]) {
  if (!subjectIds.length) return [];
  return query
    .select()
    .from(subjectRefs)
    .where(inArray(subjectRefs.subjectId, [...subjectIds]))
    .orderBy(asc(subjectRefs.sortOrder), asc(subjectRefs.id));
}

export const subjectsRoute = new Hono()
  /**
   * POST /subjects/list
   * List the owner's subjects, newest first, with an optional name/description search.
   */
  .post("/list", zValidator("json", listSubjectsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { query } = c.req.valid("json");
    const conditions: SQL[] = [eq(subjects.userId, session.user.id)];
    if (query) {
      const pattern = `%${query}%`;
      conditions.push(or(ilike(subjects.name, pattern), ilike(subjects.description, pattern))!);
    }

    const rows = await db
      .select()
      .from(subjects)
      .where(and(...conditions))
      .orderBy(desc(subjects.updatedAt), desc(subjects.id))
      .limit(100);
    const refsBySubject = groupSubjectRefs(
      await listSubjectRefs(
        db,
        rows.map((row) => row.id),
      ),
    );

    return ok(c, {
      items: rows.map((row) => toSubject(row, refsBySubject.get(row.id) ?? [])),
    });
  })

  /**
   * POST /subjects/create
   * Create a subject with ordered references. Each user is capped at 50 subjects.
   */
  .post("/create", zValidator("json", createSubjectSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const input = c.req.valid("json");
    const ownerId = session.user.id;
    const invalid = await validateRefs(c, ownerId, input.refs);
    if (invalid) return invalid;

    return db.transaction(async (tx) => {
      // Serialize writes per owner so concurrent creates cannot exceed the 50-subject cap.
      const [owner] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, ownerId))
        .for("update");
      if (!owner) return errors.unauthorized(c);

      const [{ value: subjectCount }] = await tx
        .select({ value: count() })
        .from(subjects)
        .where(eq(subjects.userId, ownerId));
      if (subjectCount >= MAX_SUBJECTS_PER_USER) {
        return errors.badRequest(c, `Subjects are limited to ${MAX_SUBJECTS_PER_USER} per user`);
      }

      const [created] = await tx
        .insert(subjects)
        .values({
          userId: ownerId,
          name: input.name,
          description: input.description ?? "",
        })
        .returning();

      if (input.refs?.length) {
        await tx.insert(subjectRefs).values(subjectRefValues(created.id, input.refs));
      }
      const refs = await listSubjectRefs(tx, [created.id]);
      return ok(c, toSubject(created, refs));
    });
  })

  /**
   * POST /subjects/update
   * Update the owner's subject; provided refs replace the whole ordered reference list.
   */
  .post("/update", zValidator("json", updateSubjectSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const input = c.req.valid("json");
    const ownerId = session.user.id;
    const invalid = await validateRefs(c, ownerId, input.refs);
    if (invalid) return invalid;

    return db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: subjects.id })
        .from(subjects)
        .where(and(eq(subjects.id, input.id), eq(subjects.userId, ownerId)));
      if (!existing) return errors.notFound(c, "Subject not found");

      const updates: { name?: string; description?: string; updatedAt: Date } = {
        updatedAt: new Date(),
      };
      if (input.name !== undefined) updates.name = input.name;
      if (input.description !== undefined) updates.description = input.description;

      const [updated] = await tx
        .update(subjects)
        .set(updates)
        .where(and(eq(subjects.id, input.id), eq(subjects.userId, ownerId)))
        .returning();
      if (!updated) return errors.notFound(c, "Subject not found");

      if (input.refs !== undefined) {
        await tx.delete(subjectRefs).where(eq(subjectRefs.subjectId, input.id));
        if (input.refs.length) {
          await tx.insert(subjectRefs).values(subjectRefValues(input.id, input.refs));
        }
      }
      const refs = await listSubjectRefs(tx, [input.id]);
      return ok(c, toSubject(updated, refs));
    });
  })

  /**
   * POST /subjects/delete
   * Delete the owner's subject; its references cascade.
   */
  .post("/delete", zValidator("json", deleteSubjectSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { id } = c.req.valid("json");
    const [deleted] = await db
      .delete(subjects)
      .where(and(eq(subjects.id, id), eq(subjects.userId, session.user.id)))
      .returning({ id: subjects.id });
    if (!deleted) return errors.notFound(c, "Subject not found");

    return ok(c, { id: deleted.id });
  });

export default subjectsRoute;
