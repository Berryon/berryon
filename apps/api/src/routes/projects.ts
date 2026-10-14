import { zValidator } from "@hono/zod-validator";
import {
  createProjectSchema,
  type ListProjects,
  listProjectsSchema,
  projectIdSchema,
  updateProjectQuerySchema,
  updateProjectSchema,
} from "@repo/shared";
import { and, desc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { projects } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";

const { canvasData: _canvasData, ...projectMetadataColumns } = getTableColumns(projects);

async function listUserProjects(userId: string, { page, limit }: ListProjects) {
  const offset = (page - 1) * limit;

  return db.query.projects.findMany({
    columns: {
      id: true,
      userId: true,
      name: true,
      description: true,
      thumbnail: true,
      isPublic: true,
      createdAt: true,
      updatedAt: true,
    },
    where: and(eq(projects.userId, userId), isNull(projects.deletedAt)),
    limit,
    offset,
    orderBy: [desc(projects.updatedAt)],
    with: {
      images: {
        columns: {
          id: true,
          r2Url: true,
          mediaType: true,
          width: true,
          height: true,
        },
        limit: 1,
        orderBy: (images, { desc }) => [desc(images.createdAt)],
      },
    },
  });
}

const projectsRoute = new Hono()
  /**
   * POST /projects/list
   * List user's project summaries with pagination.
   */
  .post("/list", zValidator("json", listProjectsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { page, limit } = c.req.valid("json");
    const userProjects = await listUserProjects(session.user.id, { page, limit });

    return ok(c, {
      projects: userProjects,
      pagination: { page, limit },
    });
  })

  /**
   * GET /projects
   * Deprecated compatibility route. Use POST /projects/list for new clients.
   */
  .get("/", zValidator("query", listProjectsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { page, limit } = c.req.valid("query");
    const userProjects = await listUserProjects(session.user.id, { page, limit });

    return ok(c, {
      projects: userProjects,
      pagination: { page, limit },
    });
  })

  /**
   * GET /projects/:id
   * Get project details with full canvas data and recent images
   */
  .get("/:id", zValidator("param", projectIdSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { id } = c.req.valid("param");

    const project = await db.query.projects.findFirst({
      where: and(eq(projects.id, id), isNull(projects.deletedAt)),
      with: {
        images: {
          orderBy: (images, { desc }) => [desc(images.createdAt)],
          limit: 50,
        },
      },
    });

    if (!project) {
      return errors.notFound(c, "Project not found");
    }

    // Owner payload includes private canvas state and generation history.
    if (project.userId !== session.user.id) {
      return errors.forbidden(c);
    }

    return ok(c, project);
  })

  /**
   * POST /projects
   * Create a new project
   */
  .post("/", zValidator("json", createProjectSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const data = c.req.valid("json");

    const [newProject] = await db
      .insert(projects)
      .values({
        ...data,
        defaultChatComposerMode: data.defaultChatComposerMode ?? "agent",
        userId: session.user.id,
        // canvasData uses default value from schema (empty object)
      })
      .returning();

    return ok(c, newProject, 201);
  })

  /**
   * PATCH /projects/:id
   * Update a project (name, description, canvas data, etc.)
   */
  .patch(
    "/:id",
    zValidator("param", projectIdSchema),
    zValidator("query", updateProjectQuerySchema),
    zValidator("json", updateProjectSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) {
        return errors.unauthorized(c);
      }

      const { id } = c.req.valid("param");
      const updates = c.req.valid("json");

      const project = await db.query.projects.findFirst({
        columns: { id: true, userId: true },
        where: and(eq(projects.id, id), isNull(projects.deletedAt)),
      });

      if (!project) {
        return errors.notFound(c, "Project not found");
      }

      if (project.userId !== session.user.id) {
        return errors.forbidden(c);
      }

      const update = db
        .update(projects)
        .set({
          ...updates,
          updatedAt: new Date(),
          reviewRevision: sql`${projects.reviewRevision} + 1`,
        })
        .where(eq(projects.id, id));
      const [updatedProject] =
        c.req.valid("query").response === "metadata"
          ? await update.returning(projectMetadataColumns)
          : await update.returning();

      return ok(c, updatedProject);
    },
  )

  /**
   * DELETE /projects/:id
   * Soft delete a project
   */
  .delete("/:id", zValidator("param", projectIdSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { id } = c.req.valid("param");

    const project = await db.query.projects.findFirst({
      columns: { id: true, userId: true },
      where: and(eq(projects.id, id), isNull(projects.deletedAt)),
    });

    if (!project) {
      return errors.notFound(c, "Project not found");
    }

    if (project.userId !== session.user.id) {
      return errors.forbidden(c);
    }

    // Soft delete
    await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, id));

    return ok(c, { message: "Project deleted successfully" });
  });

export default projectsRoute;
