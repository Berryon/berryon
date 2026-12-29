import { getPgliteClient } from "@repo/api/desktop-database";

interface QueryClient {
  query<T>(sql: string): Promise<{ rows: T[] }>;
}

export async function countActiveGenerations(
  client: QueryClient | null = getPgliteClient(),
): Promise<number> {
  const result = await client?.query<{ count: number }>(
    `select count(*)::int as count from generation_tasks
     where status in ('queued', 'awaiting_submission', 'running') and deleted_at is null
     and provider = 'desktop_cloud'`,
  );
  return result?.rows[0]?.count ?? 0;
}
