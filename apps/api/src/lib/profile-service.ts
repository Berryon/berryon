import type { GetProfileDetail, ProfileDetail, UpdatePublicProfile } from "@repo/shared";
import {
  getProfileDetailSchema,
  normalizeProfileHandle,
  updatePublicProfileSchema,
} from "@repo/shared";
import { and, count, desc, eq, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { db } from "../db";
import { exploreAssets, exploreWorks, user } from "../db/schema";
import {
  buildSummary,
  createCursor,
  groupAssetsByWorkId,
  parseCursor,
  pickCoverAsset,
} from "./explore-service-helpers";

type ProfileErrorCode = "BAD_REQUEST" | "CONFLICT" | "NOT_FOUND";

type PublicProfileUpdateResult = {
  id: string;
  handle: string | null;
  name: string;
  image: string | null;
  bio: string | null;
  website: string | null;
};

export class ProfileServiceError extends Error {
  constructor(
    message: string,
    public readonly status: ContentfulStatusCode,
    public readonly code: ProfileErrorCode,
  ) {
    super(message);
    this.name = "ProfileServiceError";
  }
}

async function getSummaryAssetsByWorkIds(workIds: string[]) {
  if (workIds.length === 0) {
    return [];
  }

  return db
    .select({
      id: exploreAssets.id,
      workId: exploreAssets.workId,
      resultUrlSnapshot: exploreAssets.resultUrlSnapshot,
      width: exploreAssets.width,
      height: exploreAssets.height,
    })
    .from(exploreAssets)
    .where(inArray(exploreAssets.workId, workIds))
    .orderBy(exploreAssets.sortOrder, exploreAssets.createdAt);
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

export async function getProfileDetail(
  input: GetProfileDetail,
  viewerUserId?: string,
): Promise<ProfileDetail | null> {
  const parsed = getProfileDetailSchema.parse(input);
  const cursor = parseCursor(parsed.cursor);
  if (parsed.cursor != null && !cursor) {
    throw new ProfileServiceError("Invalid cursor", 400, "BAD_REQUEST");
  }

  const [profileUser] = await db
    .select({
      id: user.id,
      handle: user.handle,
      name: user.name,
      image: user.image,
      bio: user.bio,
      website: user.website,
    })
    .from(user)
    .where(eq(user.handle, parsed.handle))
    .limit(1);

  if (!profileUser?.handle) {
    return null;
  }

  const publicWorkConditions = [
    eq(exploreWorks.userId, profileUser.id),
    eq(exploreWorks.isPublic, true),
    isNull(exploreWorks.deletedAt),
  ];

  const [{ value: postCount }] = await db
    .select({ value: count() })
    .from(exploreWorks)
    .where(and(...publicWorkConditions));

  if (cursor) {
    publicWorkConditions.push(
      or(
        lt(exploreWorks.updatedAt, cursor.updatedAt),
        and(eq(exploreWorks.updatedAt, cursor.updatedAt), sql`${exploreWorks.id} < ${cursor.id}`),
      )!,
    );
  }

  const rows = await db
    .select({ work: exploreWorks })
    .from(exploreWorks)
    .where(and(...publicWorkConditions))
    .orderBy(desc(exploreWorks.updatedAt), desc(exploreWorks.id))
    .limit(parsed.size + 1);

  const pageRows = rows.slice(0, parsed.size);
  const workIds = pageRows.map((row) => row.work.id);
  const assets = await getSummaryAssetsByWorkIds(workIds);
  const assetsByWorkId = groupAssetsByWorkId(assets);

  const works = pageRows.map((row) => {
    const workAssets = assetsByWorkId.get(row.work.id) ?? [];
    return buildSummary({
      work: row.work,
      author: profileUser,
      mediaCount: workAssets.length,
      coverAsset: pickCoverAsset(row.work, workAssets),
    });
  });

  let nextCursor: string | null = null;
  if (rows.length > parsed.size) {
    const lastPageRow = pageRows[pageRows.length - 1];
    if (lastPageRow) {
      nextCursor = createCursor(lastPageRow.work);
    }
  }

  return {
    id: profileUser.id,
    handle: profileUser.handle,
    name: profileUser.name,
    image: profileUser.image,
    bio: profileUser.bio,
    website: profileUser.website,
    postCount,
    isOwner: viewerUserId === profileUser.id,
    works,
    nextCursor,
  };
}

export async function updatePublicProfile(
  userId: string,
  input: UpdatePublicProfile,
): Promise<PublicProfileUpdateResult> {
  const parsed = updatePublicProfileSchema.parse(input);
  const values: Partial<Pick<typeof user.$inferInsert, "handle" | "bio" | "website">> = {};

  if (parsed.handle !== undefined) {
    const handle = normalizeProfileHandle(parsed.handle);
    const [existing] = await db
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.handle, handle), ne(user.id, userId)))
      .limit(1);

    if (existing) {
      throw new ProfileServiceError("Handle is already taken", 409, "CONFLICT");
    }

    values.handle = handle;
  }

  if (parsed.bio !== undefined) {
    values.bio = parsed.bio;
  }

  if (parsed.website !== undefined) {
    values.website = parsed.website;
  }

  try {
    const [updated] = await db
      .update(user)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning({
        id: user.id,
        handle: user.handle,
        name: user.name,
        image: user.image,
        bio: user.bio,
        website: user.website,
      });

    if (!updated) {
      throw new ProfileServiceError("User not found", 404, "NOT_FOUND");
    }

    return updated;
  } catch (error) {
    if (error instanceof ProfileServiceError) {
      throw error;
    }
    if (isUniqueViolation(error)) {
      throw new ProfileServiceError("Handle is already taken", 409, "CONFLICT");
    }
    throw error;
  }
}
