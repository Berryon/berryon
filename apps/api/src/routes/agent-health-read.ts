import {
  HEALTH_PAGE_SIZE,
  type HealthIssue,
  type HealthIssueDetail,
  type HealthIssueInput,
  type HealthOverview,
  type HealthOverviewInput,
  type HealthRun,
} from "@repo/shared";
import { type SQL, sql } from "drizzle-orm";
import { db } from "../db";
import { sanitizeAgentConversationValue } from "./admin-agent-conversation-sanitizer";
import { usableHealthRun } from "./agent-health-signals";

type Transaction = Pick<typeof db, "execute">;
const snapshot = { isolationLevel: "repeatable read", accessMode: "read only" } as const;
const active = sql`o.verdict in ('candidate', 'confirmed')`;
const passed = sql`o.verdict = 'passed' and ${usableHealthRun}
  and i.deployed_at <= now() and r.created_at >= i.deployed_at
  and i.fix_version ~ '^[a-f0-9]{7,64}$' and r.release_version = i.fix_version`;

// A search must not reveal hidden content through its match count. Use the same
// redacted prefix for search and display, including user-supplied project names.
const sensitiveText = [
  "(data:|[?&#][^[:space:]=]+[=]|bearer[[:space:]]+).*",
  '(authorization|cookie|token|password|api[ _-]?key|secret|credential|private[ _-]?key)["[:space:]]*[:=].*',
  "(https?://|www[.]|sk-)[^[:space:]]+",
  "[^[:space:]@]*@[^[:space:]]*",
].join("|");
function preview(value: SQL) {
  return sql`left(regexp_replace(${value}, ${sensitiveText}, '[REDACTED]', 'gi'), 160)`;
}

const project = preview(sql`p.name`);
const prompt = preview(sql`(
  select nullif(trim(string_agg(segment ->> 'content', ' ' order by position)), '')
  from json_array_elements(
    case when json_typeof(m.content) = 'array' then m.content else '[]'::json end
  ) with ordinality as parts(segment, position)
  where segment ->> 'type' = 'text' and json_typeof(segment -> 'content') = 'string'
)`);
const previewJoins = sql`
  join projects p on p.id = r.project_id
  left join agent_messages m on m.id = r.user_message_id and m.role = 'user'
    and m.project_id = r.project_id and m.user_id = r.user_id`;

async function issues(tx: Transaction, issueId?: string): Promise<HealthIssue[]> {
  // (issue_id, run_id) is unique, so only users need a distinct count here.
  const rows = await tx.execute<HealthIssue>(sql`
    select i.id, i.signal, i.fingerprint, i.status, i.revision, i.pr,
      i.fix_version as "fixVersion", i.deployed_at as "deployedAt",
      min(r.created_at) filter (where ${active}) as first,
      max(r.created_at) filter (where ${active}) as latest,
      count(*) filter (where ${active})::int as count,
      count(distinct r.user_id) filter (where ${active})::int as users,
      count(*) filter (where ${passed})::int as passed
    from agent_issues i
    left join agent_issue_occurrences o on o.issue_id = i.id
    left join agent_runs r on r.id = o.run_id
    ${issueId ? sql`where i.id = ${issueId}` : sql.empty()}
    group by i.id
    ${issueId ? sql.empty() : sql`having bool_or(${active})`}
    order by latest desc, i.id
  `);
  return rows.map((row) => ({
    ...row,
    // Runs can disappear via project deletion outside an admin review.
    status: row.status === "verified" && !row.passed ? "pending" : row.status,
    first: row.first && new Date(row.first).toISOString(),
    latest: row.latest && new Date(row.latest).toISOString(),
    deployedAt: row.deployedAt && new Date(row.deployedAt).toISOString(),
  }));
}

// Select just IDs and timestamps until pagination. Counting the same relation
// separately preserves the true match count on an empty, out-of-range page.
async function runPage(tx: Transaction, matching: SQL, page: number, checkIssue?: string) {
  const limit = checkIssue ? 10 : HEALTH_PAGE_SIZE;
  const [result] = await tx.execute<{ matches: number; runs: HealthRun[] }>(sql`
    with matching as (${matching}), page as (
      select id from matching order by created_at desc, id desc
      limit ${limit} offset ${(page - 1) * limit}
    )
    select (select count(*)::int from matching) as matches,
      coalesce(json_agg(rows order by rows."createdAt" desc, rows.id desc), '[]') as runs
    from (
      select r.id, ${project} as project, ${prompt} as prompt,
        r.status, r.created_at as "createdAt", r.release_version as version,
        greatest(0, floor(extract(epoch from r.updated_at - r.created_at) * 1000)) as "durationMs",
        (
          select json_agg(json_build_object(
            'issueId', i.id, 'signal', i.signal, 'code', o.code,
            'firstChunkMs', o.first_chunk_ms, 'verdict', o.verdict
          ) order by i.id)
          from agent_issue_occurrences o join agent_issues i on i.id = o.issue_id
          where o.run_id = r.id and (${active}
            ${checkIssue ? sql`or (i.id = ${checkIssue} and ${passed})` : sql.empty()})
        ) as hits
      from page join agent_runs r on r.id = page.id
      ${previewJoins}
    ) rows
  `);
  return {
    matches: result.matches,
    runs: result.runs.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt).toISOString(),
      project: String(sanitizeAgentConversationValue(row.project)),
      prompt: row.prompt && String(sanitizeAgentConversationValue(row.prompt)),
    })),
  };
}

function searchFilter(term: string) {
  const contains = (value: SQL) => sql`strpos(lower(${value}), lower(${term})) > 0`;
  return sql`and (
    ${contains(project)} or ${contains(prompt)}
    or exists (
      select 1 from agent_issue_occurrences o join agent_issues i on i.id = o.issue_id
      where o.run_id = r.id and ${active}
        and (${contains(sql`i.fingerprint`)} or ${contains(sql`o.code`)})
    )
  )`;
}

async function summarize(tx: Transaction, days: HealthOverviewInput["days"], to?: string) {
  const [clock] = await tx.execute<{ anchor: string; scanned: string | null }>(sql`
    select least(${to ?? null}::timestamptz, now()) as anchor,
      (select scanned_at from agent_health_cursor where id = 'main') as scanned
  `);
  const size = days === 1 ? 12 : days;
  const width = (days * 86_400_000) / size;
  const from = Date.parse(clock.anchor) - size * width;
  const boundary = (index: number) => new Date(from + index * width).toISOString();
  const buckets = Array.from({ length: size }, (_, index) => ({
    start: boundary(index),
    end: boundary(index + 1),
    total: 0,
    flagged: 0,
  }));
  const counts = await tx.execute<{
    bucket: number | null;
    total: number;
    flagged: number;
    users: number;
  }>(sql`
    with windowed as (
      select floor(extract(epoch from r.created_at - ${boundary(0)}::timestamptz) / ${width / 1000})::int as bucket,
        case when exists (
          select 1 from agent_issue_occurrences o where o.run_id = r.id and ${active}
        ) then r.user_id end as affected_user
      from agent_runs r
      where r.created_at >= ${boundary(0)} and r.created_at < ${boundary(size)}
    )
    select bucket, count(*)::int as total, count(affected_user)::int as flagged,
      count(distinct affected_user)::int as users
    from windowed group by grouping sets ((bucket), ())
  `);
  const { total, flagged, users } = counts.find((row) => row.bucket === null)!;
  for (const row of counts) {
    if (row.bucket === null) continue;
    buckets[row.bucket].total = row.total;
    buckets[row.bucket].flagged = row.flagged;
  }
  return {
    total,
    flagged,
    users,
    buckets,
    scannedAt: clock.scanned && new Date(clock.scanned).toISOString(),
  };
}

export async function healthOverview(input: HealthOverviewInput): Promise<HealthOverview> {
  return db.transaction(async (tx) => {
    const summary = await summarize(tx, input.days, input.to);
    const { buckets } = summary;
    const ledger = await issues(tx);
    const first = buckets[input.bucket ?? 0];
    const last = buckets[input.bucket ?? buckets.length - 1];
    if (!first || !summary.flagged) return { ...summary, issues: ledger, runs: [], matches: 0 };
    const matching = sql`
      select r.id, r.created_at from agent_runs r
      ${input.search ? previewJoins : sql.empty()}
      where r.created_at >= ${first.start} and r.created_at < ${last.end}
        and exists (
          select 1 from agent_issue_occurrences o join agent_issues i on i.id = o.issue_id
          where o.run_id = r.id and ${active}
            ${input.signal ? sql`and i.signal = ${input.signal}` : sql.empty()}
        )
        ${input.search ? searchFilter(input.search) : sql.empty()}
    `;
    return { ...summary, issues: ledger, ...(await runPage(tx, matching, input.page)) };
  }, snapshot);
}

export async function healthIssue(input: HealthIssueInput): Promise<HealthIssueDetail | null> {
  return db.transaction(async (tx) => {
    const [issue] = await issues(tx, input.issueId);
    if (!issue) return null;
    const matching = (verdict: SQL) => sql`
      select r.id, r.created_at from agent_issue_occurrences o
      join agent_issues i on i.id = o.issue_id
      join agent_runs r on r.id = o.run_id
      where i.id = ${issue.id} and ${verdict}
    `;
    const samples = await runPage(tx, matching(active), input.page);
    const checks = issue.passed ? (await runPage(tx, matching(passed), 1, issue.id)).runs : [];
    return { issue, samples: samples.runs, matches: samples.matches, checks };
  }, snapshot);
}
