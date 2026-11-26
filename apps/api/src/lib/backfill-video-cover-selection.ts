import type postgres from "postgres";

export interface CoverRow {
  id: string;
  r2_url: string;
  duration: number | null;
}

type SelectionOptions = {
  force: boolean;
  projectId: string | null;
  since: string | null;
  limit: number | null;
};

/** Bound lookup as well as processing; assets have no project ownership column. */
export async function selectCoverRows(sql: postgres.Sql, options: SelectionOptions) {
  const imageRows = await sql<CoverRow[]>`
    select id, r2_url, duration from ai_images
    where media_type = 'video' and r2_url is not null
      ${options.force ? sql`` : sql`and cover_r2_url is null`}
      ${options.projectId ? sql`and project_id = ${options.projectId}` : sql``}
      ${options.since ? sql`and created_at >= ${options.since}` : sql``}
    order by created_at, id
    ${options.limit !== null ? sql`limit ${options.limit}` : sql``}
  `;
  const remaining = options.limit === null ? null : options.limit - imageRows.length;
  if (options.projectId || remaining === 0) return { imageRows, assetRows: [] as CoverRow[] };
  const assetRows = await sql<CoverRow[]>`
    select id, r2_url, duration from assets
    where type = 'video' and r2_url is not null
      ${options.force ? sql`` : sql`and thumbnail_r2_url is null`}
      ${options.since ? sql`and created_at >= ${options.since}` : sql``}
    order by created_at, id
    ${remaining !== null ? sql`limit ${remaining}` : sql``}
  `;
  return { imageRows, assetRows };
}
