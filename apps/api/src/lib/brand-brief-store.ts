import {
  type BrandBrief,
  type BrandColor,
  type BrandContext,
  type BrandKitContent,
  type BrandKitDetail,
  type BrandKitSummary,
  brandBriefSchema,
  brandKitContentSchema,
  buildBrandFontPrompt,
} from "@repo/shared";
import { and, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "../db";
import { brandKits, projects } from "../db/schema";

export class BrandKitNotFoundError extends Error {
  constructor() {
    super("Brand Kit not found");
  }
}

function toProjectBrief(
  projectId: string,
  kit: { id: string; name: string; content: BrandKitContent },
): BrandBrief {
  return brandBriefSchema.parse({
    ...kit.content,
    projectId,
    brandKitId: kit.id,
    identity: {
      ...kit.content.identity,
      name: kit.name,
    },
  });
}

function toBrandKitDetail(
  kit: { id: string; name: string; content: BrandKitContent; updatedAt: Date },
  projectCount: number,
): BrandKitDetail {
  return {
    id: kit.id,
    name: kit.name,
    content: kit.content,
    projectCount,
    updatedAt: kit.updatedAt.toISOString(),
  };
}

async function countBrandKitProjects(brandKitId: string) {
  const [result] = await db
    .select({ projectCount: count() })
    .from(projects)
    .where(and(eq(projects.brandKitId, brandKitId), isNull(projects.deletedAt)));
  return result?.projectCount ?? 0;
}

export async function readBrandBrief(projectId: string) {
  const [record] = await db
    .select({
      id: brandKits.id,
      name: brandKits.name,
      content: brandKits.content,
    })
    .from(projects)
    .leftJoin(brandKits, eq(projects.brandKitId, brandKits.id))
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!record?.id || !record.name || !record.content) return null;
  return toProjectBrief(projectId, {
    id: record.id,
    name: record.name,
    content: record.content,
  });
}

export async function listBrandKits(userId: string): Promise<BrandKitSummary[]> {
  const [records, projectCounts] = await Promise.all([
    db
      .select()
      .from(brandKits)
      .where(eq(brandKits.userId, userId))
      .orderBy(desc(brandKits.updatedAt), desc(brandKits.id)),
    db
      .select({ brandKitId: projects.brandKitId, projectCount: count() })
      .from(projects)
      .where(
        and(
          eq(projects.userId, userId),
          isNotNull(projects.brandKitId),
          isNull(projects.deletedAt),
        ),
      )
      .groupBy(projects.brandKitId),
  ]);
  const countsByBrandKit = new Map(
    projectCounts.map(({ brandKitId, projectCount }) => [brandKitId, projectCount]),
  );

  return records
    .filter((record) => record.content.status === "ready")
    .map((record) => ({
      id: record.id,
      name: record.name,
      status: record.content.status,
      primaryColors: record.content.visualDirection.primaryColors,
      primaryFontId: record.content.visualDirection.typography.primaryFontId,
      projectCount: countsByBrandKit.get(record.id) ?? 0,
      updatedAt: record.updatedAt.toISOString(),
    }));
}

export async function readBrandKit(brandKitId: string, userId: string) {
  const [kit] = await db
    .select()
    .from(brandKits)
    .where(and(eq(brandKits.id, brandKitId), eq(brandKits.userId, userId)))
    .limit(1);
  if (!kit) throw new BrandKitNotFoundError();
  return toBrandKitDetail(kit, await countBrandKitProjects(kit.id));
}

export async function createBrandKit(contentInput: BrandKitContent, userId: string) {
  const content = brandKitContentSchema.parse(contentInput);
  const name = content.identity.name.trim() || "Untitled Brand Kit";
  const [created] = await db.insert(brandKits).values({ userId, name, content }).returning();
  return toBrandKitDetail(created, 0);
}

export async function updateBrandKit(
  brandKitId: string,
  contentInput: BrandKitContent,
  userId: string,
) {
  const content = brandKitContentSchema.parse(contentInput);
  const name = content.identity.name.trim() || "Untitled Brand Kit";
  const [updated] = await db
    .update(brandKits)
    .set({ name, content, updatedAt: new Date() })
    .where(and(eq(brandKits.id, brandKitId), eq(brandKits.userId, userId)))
    .returning();
  if (!updated) throw new BrandKitNotFoundError();
  return toBrandKitDetail(updated, await countBrandKitProjects(updated.id));
}

export async function bindBrandKit(projectId: string, brandKitId: string, userId: string) {
  const [kit] = await db
    .select()
    .from(brandKits)
    .where(and(eq(brandKits.id, brandKitId), eq(brandKits.userId, userId)))
    .limit(1);
  if (!kit || kit.content.status !== "ready") throw new BrandKitNotFoundError();

  await db
    .update(projects)
    .set({ brandKitId, updatedAt: new Date() })
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));

  return toProjectBrief(projectId, kit);
}

export async function unbindBrandKit(projectId: string, userId: string) {
  await db
    .update(projects)
    .set({ brandKitId: null, updatedAt: new Date() })
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));
}

export async function deleteBrandKit(brandKitId: string, userId: string) {
  const [ownedKit] = await db
    .select({ id: brandKits.id })
    .from(brandKits)
    .where(and(eq(brandKits.id, brandKitId), eq(brandKits.userId, userId)))
    .limit(1);
  if (!ownedKit) throw new BrandKitNotFoundError();

  const projectCount = await countBrandKitProjects(brandKitId);
  const [deleted] = await db
    .delete(brandKits)
    .where(and(eq(brandKits.id, brandKitId), eq(brandKits.userId, userId)))
    .returning({ id: brandKits.id });
  if (!deleted) throw new BrandKitNotFoundError();
  return projectCount;
}

export async function writeBrandBrief(projectId: string, userId: string, brief: BrandBrief) {
  const content = brandKitContentSchema.parse(brief);
  const name = content.identity.name.trim() || "Untitled Brand Kit";

  return db.transaction(async (tx) => {
    if (brief.brandKitId) {
      const [updated] = await tx
        .update(brandKits)
        .set({ name, content, updatedAt: new Date() })
        .where(and(eq(brandKits.id, brief.brandKitId), eq(brandKits.userId, userId)))
        .returning();
      if (!updated) throw new BrandKitNotFoundError();

      await tx
        .update(projects)
        .set({ brandKitId: updated.id, updatedAt: new Date() })
        .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));
      return toProjectBrief(projectId, updated);
    }

    const [created] = await tx.insert(brandKits).values({ userId, name, content }).returning();
    await tx
      .update(projects)
      .set({ brandKitId: created.id, updatedAt: new Date() })
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));
    return toProjectBrief(projectId, created);
  });
}

export function buildBrandContextForAgent(brief: BrandBrief | null): BrandContext | null {
  if (brief?.status !== "ready") return null;
  return {
    brandName: brief.identity.name,
    positioning: brief.identity.positioning,
    audience: brief.identity.audience,
    keywords: brief.visualDirection.keywords,
    styleSummary: brief.visualDirection.styleSummary,
    colors: [
      ...brief.visualDirection.primaryColors,
      ...brief.visualDirection.secondaryColors,
      ...brief.visualDirection.neutralColors,
    ],
    typography: brief.visualDirection.typography,
    graphicLanguage: brief.visualDirection.graphicLanguage,
    layoutSystem: brief.visualDirection.layoutSystem,
    voice: brief.voice,
    references: brief.references.map((reference) => ({
      ...reference,
      useAsGenerationReference: true,
    })),
    mustUse: brief.constraints.mustUse ?? [],
    avoid: brief.constraints.avoid,
    priorityRules: brief.constraints.priorityRules,
    agentSummary: {
      promptPrefix: buildPromptPrefix(brief),
      referenceStrategy: buildReferenceStrategy(brief),
      negativePrompt: stripEmbeddedImageData(brief.agentSummary.negativePrompt),
      missingInfoPolicy: brief.agentSummary.missingInfoPolicy,
      updatedAt: brief.agentSummary.updatedAt,
    },
  };
}

function buildPromptPrefix(brief: BrandBrief): string {
  const colors = [
    ...brief.visualDirection.primaryColors,
    ...brief.visualDirection.secondaryColors,
    ...brief.visualDirection.neutralColors,
  ]
    .map((color: BrandColor) => `${color.name ? `${color.name} ` : ""}${color.hex}`)
    .join(", ");
  const avoid = brief.constraints.avoid.join(", ");
  const layout = brief.visualDirection.layoutSystem.composition;
  const voice = brief.voice.tone.join(", ");
  const graphic = [
    brief.visualDirection.graphicLanguage.iconStyle,
    brief.visualDirection.graphicLanguage.illustrationStyle,
  ]
    .filter(Boolean)
    .join(", ");
  return [
    `Brand context: ${brief.identity.name || "Unnamed brand"}.`,
    brief.identity.positioning ? `Positioning: ${brief.identity.positioning}.` : "",
    brief.identity.audience ? `Audience: ${brief.identity.audience}.` : "",
    brief.visualDirection.styleSummary
      ? `Visual style: ${brief.visualDirection.styleSummary}.`
      : "",
    colors ? `Use color system: ${colors}.` : "",
    buildBrandFontPrompt(brief.visualDirection.typography),
    brief.visualDirection.typography.personality
      ? `Typography mood: ${brief.visualDirection.typography.personality}.`
      : "",
    layout ? `Layout system: ${layout}.` : "",
    graphic ? `Graphic language: ${graphic}.` : "",
    voice ? `Voice tone: ${voice}.` : "",
    avoid ? `Avoid: ${avoid}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function buildReferenceStrategy(brief: BrandBrief): string {
  const usableRefs = brief.references;
  if (usableRefs.length === 0) {
    return "";
  }
  return usableRefs
    .map((reference) => {
      const label = reference.note?.trim() || reference.type;
      return `${reference.type}: ${label}`;
    })
    .join("; ");
}

function stripEmbeddedImageData(value: string) {
  return value.replace(/data:[^\s"'<>)]*;base64,[A-Za-z0-9+/=]+/gi, "[image reference]");
}
