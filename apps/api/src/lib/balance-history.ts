import { LEGACY_CREDIT_MICRO_USD } from "@repo/shared";
import { sql } from "drizzle-orm";
import { db } from "../db";

/** Legacy daily-allowance churn is noise in the history. */
export const HIDDEN_LEGACY_CREDIT_RECORD_TYPES = ["daily_grant", "daily_expire"] as const;

export type BalanceHistoryEntry = {
  id: string;
  /** `ledger` for micro-USD entries; `legacy_credits` for converted credit records. */
  source: "ledger" | "legacy_credits";
  type: string;
  amountMicroUsd: number;
  balanceAfterMicroUsd: number;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

type Row = {
  id: string;
  source: "ledger" | "legacy_credits";
  type: string;
  amount_micro_usd: string | number;
  balance_after_micro_usd: string | number;
  metadata: Record<string, unknown> | null;
  created_at: Date | string;
};

/**
 * One page of balance history, newest first. Entries from the legacy credit
 * ledger are converted at $0.01 per credit and marked `legacy_credits`.
 */
export async function getBalanceHistory(
  userId: string,
  page: number,
  limit: number,
): Promise<{ entries: BalanceHistoryEntry[]; total: number }> {
  const offset = (page - 1) * limit;
  const hidden = sql.join(
    HIDDEN_LEGACY_CREDIT_RECORD_TYPES.map((type) => sql`${type}`),
    sql`, `,
  );

  const [hasLegacyRows] = (await db.execute(sql`
    SELECT 1 AS present
    FROM credit_records
    WHERE user_id = ${userId} AND type NOT IN (${hidden})
    LIMIT 1
  `)) as unknown as Array<{ present: number }>;

  if (!hasLegacyRows) {
    const [rows, totals] = await Promise.all([
      db.execute(sql`
        SELECT id, 'ledger' AS source, type, amount_micro_usd, balance_after_micro_usd, metadata, created_at
        FROM balance_ledger
        WHERE user_id = ${userId}
        ORDER BY created_at DESC, id DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
      db.execute(sql`
        SELECT count(*)::int AS total
        FROM balance_ledger
        WHERE user_id = ${userId}
      `),
    ]);

    const entries = (rows as unknown as Row[]).map((row) => ({
      id: row.id,
      source: row.source,
      type: row.type,
      amountMicroUsd: Number(row.amount_micro_usd),
      balanceAfterMicroUsd: Number(row.balance_after_micro_usd),
      metadata: row.metadata,
      createdAt: new Date(row.created_at).toISOString(),
    }));
    const [totalRow] = totals as unknown as Array<{ total: number }>;
    return { entries, total: totalRow?.total ?? 0 };
  }

  const history = sql`
    SELECT id, 'ledger' AS source, type, amount_micro_usd, balance_after_micro_usd, metadata, created_at
    FROM balance_ledger
    WHERE user_id = ${userId}
    UNION ALL
    SELECT id, 'legacy_credits' AS source, type,
      amount::bigint * ${LEGACY_CREDIT_MICRO_USD} AS amount_micro_usd,
      balance_after::bigint * ${LEGACY_CREDIT_MICRO_USD} AS balance_after_micro_usd,
      metadata, created_at
    FROM credit_records
    WHERE user_id = ${userId} AND type NOT IN (${hidden})
  `;

  const [rows, totals] = await Promise.all([
    db.execute(sql`${history} ORDER BY created_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`),
    db.execute(sql`SELECT count(*)::int AS total FROM (${history}) AS history`),
  ]);

  const entries = (rows as unknown as Row[]).map((row) => ({
    id: row.id,
    source: row.source,
    type: row.type,
    amountMicroUsd: Number(row.amount_micro_usd),
    balanceAfterMicroUsd: Number(row.balance_after_micro_usd),
    metadata: row.metadata,
    createdAt: new Date(row.created_at).toISOString(),
  }));
  const [totalRow] = totals as unknown as Array<{ total: number }>;
  return { entries, total: totalRow?.total ?? 0 };
}
