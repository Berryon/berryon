import {
  ArrowClockwise,
  CaretRight,
  ChatTeardrop,
  CheckCircle,
  Circle,
  CircleDashed,
  CircleHalf,
  ClockCountdown,
  CopySimple,
  CreditCard,
  Hourglass,
  ImageBroken,
  MagnifyingGlass,
  Package,
  Prohibit,
  StopCircle,
  WarningCircle,
  Wrench,
  XCircle,
} from "@phosphor-icons/react";

import {
  type HealthIssue,
  type HealthOverview,
  type HealthOverviewInput,
  type HealthRun,
  type HealthSignal,
  healthSignalSchema,
} from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api, unwrap } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatAgentDuration } from "./agent-conversation-format";
import { filterHealthRuns, healthIssueCode } from "./agent-health-input";
import { HealthIssueSheet } from "./agent-health-issue-sheet";
import { HealthPager, HealthReadState, Picker, useHealthLabels } from "./agent-health-ui";
import { AgentRunDetailSheet } from "./agent-run-detail-sheet";

const signals = {
  delivery: Package,
  slow: ClockCountdown,
  failure: XCircle,
  retry: ArrowClockwise,
  repeat: CopySimple,
  balance: CreditCard,
  cancelled: StopCircle,
  blocked: Prohibit,
  limit: Hourglass,
  generation: ImageBroken,
  tool: Wrench,
  empty: ChatTeardrop,
};
const stateIcons = {
  open: Circle,
  working: CircleHalf,
  pending: CircleDashed,
  verified: CheckCircle,
};

function Overview({
  summary,
  selected,
  onSelect,
}: {
  summary: HealthOverview;
  selected?: number;
  onSelect: (start?: number) => void;
}) {
  const { t, stamp } = useHealthLabels();
  const { buckets, flagged, total, users } = summary;
  const peak = Math.max(1, ...buckets.map((b) => b.total));
  return (
    <section
      aria-label={t("agentHealth.overview")}
      className="flex flex-col gap-4 rounded-xl border bg-card px-4 py-5 sm:flex-row sm:items-center sm:px-6"
    >
      <dl className="grid flex-1 grid-cols-3 divide-x">
        {Object.entries({
          [t("agentHealth.total")]: total,
          [t("agentHealth.flagged")]: flagged,
          [t("agentHealth.users")]: users,
        }).map(([label, count]) => (
          <div key={label} className="space-y-1.5 px-2 first:pl-0 sm:px-5 lg:px-8">
            <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
            <dd
              className={cn(
                "text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl",
                label === t("agentHealth.flagged") && "text-primary",
              )}
            >
              {count}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center gap-5 border-t pt-4 sm:w-2/5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5 lg:pl-8">
        <div className="shrink-0 space-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-xs bg-foreground/35" />
            {t("agentHealth.other")}
          </div>
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-xs bg-primary" />
            {t("agentHealth.attention")}
          </div>
        </div>
        <TooltipProvider delayDuration={100}>
          <div className="min-w-0 flex-1">
            <div className="flex h-12 items-end gap-0.5">
              {buckets.map(({ start, end, total, flagged }, index) => {
                const label = `${stamp(start)} – ${stamp(end)} · ${t("agentHealth.bucket", { total, flagged })}`;
                return (
                  <Tooltip key={start}>
                    <TooltipTrigger
                      aria-label={label}
                      aria-pressed={selected === index}
                      onClick={() => onSelect(selected === index ? undefined : index)}
                      className={cn(
                        selected !== undefined && selected !== index && "opacity-40",
                        "flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-sm hover:bg-muted focus-visible:ring-1",
                      )}
                    >
                      <span
                        className="flex w-full max-w-6 flex-col justify-end overflow-hidden rounded-xs bg-foreground/35"
                        style={{ height: total ? `${(100 * total) / peak}%` : 1 }}
                      >
                        {total > 0 && (
                          <span
                            className="bg-primary"
                            style={{ height: `${(100 * flagged) / total}%` }}
                          />
                        )}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>{label}</TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
            <div className="mt-1 flex flex-wrap justify-between gap-x-1 text-[11px] tabular-nums text-muted-foreground">
              <span>{stamp(buckets[0]?.start)}</span>
              <span>{stamp(buckets.at(-1)?.end ?? null)}</span>
            </div>
          </div>
        </TooltipProvider>
      </div>
    </section>
  );
}

function SignalLabel({ signal }: { signal: HealthSignal }) {
  const { t } = useTranslation("admin");
  const Icon = signals[signal];
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <Icon
        className={cn(
          "size-4",
          signal === "failure" ? "text-destructive" : "text-muted-foreground",
        )}
      />
      {t(`agentHealth.signals.${signal}`)}
    </span>
  );
}

function RunList({ rows, onOpen }: { rows: HealthRun[]; onOpen: (row: HealthRun) => void }) {
  const { t, stamp, evidence } = useHealthLabels();
  const longest = Math.max(1, ...rows.map((run) => run.durationMs));
  return (
    <div className="overflow-hidden rounded-xl border">
      <Table className="table-fixed">
        <TableHeader className="hidden bg-muted/70 md:table-header-group">
          <TableRow>
            <TableHead className="w-[30%] pl-5">{t("agentHealth.request")}</TableHead>
            <TableHead>{t("agentHealth.reason")}</TableHead>
            <TableHead className="w-28">{t("agentHealth.runStatus")}</TableHead>
            <TableHead className="w-28">{t("agentHealth.duration")}</TableHead>
            <TableHead className="w-36">{t("agentConversations.detail.started")}</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">{t("agentConversations.view")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((run) => {
            const status = t(`agentConversations.status.${run.status}`);
            const duration = formatAgentDuration(run.durationMs);
            return (
              <TableRow
                key={run.id}
                className="group relative block cursor-pointer py-3 md:table-row md:py-0"
              >
                <TableCell className="block px-4 py-1 md:table-cell md:py-3.5 md:pl-5">
                  <button
                    type="button"
                    className="block w-full truncate text-left font-medium after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                    onClick={() => onOpen(run)}
                  >
                    {run.prompt || t("agentConversations.noPrompt")}
                  </button>
                  <div className="mt-1 truncate text-xs text-muted-foreground">{run.project}</div>
                </TableCell>
                <TableCell className="block px-4 py-1 md:table-cell md:p-3">
                  <div className="space-y-1">
                    {run.hits.map((hit) => (
                      <div key={hit.issueId} className="flex flex-wrap items-center gap-x-2">
                        <SignalLabel signal={hit.signal} />
                        <span className="min-w-0 break-all text-xs leading-5 text-muted-foreground">
                          {evidence(hit)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-3 text-xs tabular-nums text-muted-foreground md:hidden">
                    {status} · {duration} · {stamp(run.createdAt)}
                    <CaretRight className="ml-auto" />
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <span className={cn("text-sm", run.status === "failed" && "text-destructive")}>
                    {status}
                  </span>
                </TableCell>
                <TableCell className="hidden tabular-nums md:table-cell">
                  {duration}
                  <div className="mt-2 h-1 w-18 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-muted-foreground"
                      style={{ width: `${(100 * run.durationMs) / longest}%` }}
                    />
                  </div>
                </TableCell>
                <TableCell className="hidden text-xs tabular-nums text-muted-foreground md:table-cell">
                  {stamp(run.createdAt)}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <CaretRight className="text-muted-foreground group-hover:text-foreground" />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function IssueList({ rows, onOpen }: { rows: HealthIssue[]; onOpen: (id: string) => void }) {
  const { t, stamp, states } = useHealthLabels();
  return (
    <div className="divide-y overflow-hidden rounded-xl border">
      <div className="hidden grid-cols-[minmax(0,1fr)_10rem_5rem_5rem_8rem_1rem] bg-muted/70 px-5 py-3 text-xs text-muted-foreground md:grid">
        <span>{t("agentHealth.issueTitle")}</span>
        <span>{t("agentHealth.state")}</span>
        <span>{t("agentHealth.hits")}</span>
        <span>{t("agentHealth.users")}</span>
        <span>{t("agentHealth.latest")}</span>
      </div>
      {rows.map((issue) => {
        const Icon = stateIcons[issue.status];
        const code = healthIssueCode(issue.fingerprint);
        return (
          <button
            key={issue.id}
            type="button"
            onClick={() => onOpen(issue.id)}
            className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2 px-4 py-4 text-left text-sm transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset md:grid-cols-[minmax(0,1fr)_10rem_5rem_5rem_8rem_1rem] md:px-5"
          >
            <span className="min-w-0 pr-4 font-medium">
              {t(`agentHealth.signals.${issue.signal}`)}
              {issue.pr && (
                <span className="ml-2 font-mono text-xs text-muted-foreground">#{issue.pr}</span>
              )}
              {code && (
                <span className="mt-1 block break-all font-mono text-xs font-normal text-muted-foreground">
                  {code}
                </span>
              )}
              {issue.status === "pending" && (
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  {issue.passed
                    ? t("agentHealth.passed", { count: issue.passed })
                    : t("agentHealth.noChecks")}
                </span>
              )}
            </span>
            <span className="flex max-w-28 items-center gap-2 sm:max-w-36">
              <Icon className={cn("size-4", issue.status === "pending" && "text-primary")} />
              {states[issue.status]}
            </span>
            <span className="tabular-nums max-md:hidden">{issue.count}</span>
            <span className="tabular-nums max-md:hidden">{issue.users}</span>
            <span className="text-xs tabular-nums text-muted-foreground">
              <span className="md:hidden">
                {t("agentHealth.impact", { runs: issue.count, users: issue.users })} ·{" "}
              </span>
              {stamp(issue.latest)}
            </span>
            <CaretRight className="justify-self-end text-muted-foreground" />
          </button>
        );
      })}
    </div>
  );
}

export function AgentHealthPanel({ userId }: { userId: string }) {
  const { t, stamp, states, evidence } = useHealthLabels();
  const [selected, setSelected] = useState<{ run: HealthRun; passed: boolean }>();
  const [issueId, setIssueId] = useState<string>();
  const [input, setInput] = useState<HealthOverviewInput>({ days: 7, page: 1 });
  const [tab, setTab] = useState("runs");
  const [state, setState] = useState("all");
  const [search, setSearch] = useState("");
  const [issueSearch, setIssueSearch] = useState("");
  const isRuns = tab === "runs";
  const query = useQuery({
    queryKey: adminQueryKeys.agentHealthOverview(userId, input),
    queryFn: () => unwrap(api.api.admin["agent-health"].overview.$post({ json: input })),
    placeholderData: (previous) => (input.to ? previous : undefined),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
  });
  const summary = query.isError ? undefined : query.data;
  const end = summary?.buckets.at(-1)?.end;
  const bucket = input.bucket === undefined ? undefined : summary?.buckets[input.bucket];
  const matchingIssues =
    summary?.issues.filter(
      (issue) =>
        (state === "all" || issue.status === state) &&
        [
          t(`agentHealth.signals.${issue.signal}`),
          healthIssueCode(issue.fingerprint),
          issue.pr && `#${issue.pr}`,
        ]
          .join(" ")
          .toLowerCase()
          .includes(issueSearch.trim().toLowerCase()),
    ) ?? [];
  const filter = (patch: Parameters<typeof filterHealthRuns>[2]) =>
    setInput(filterHealthRuns(input, end, patch));
  useEffect(() => {
    const value = search.trim() || undefined;
    if (value === input.search) return;
    const timer = window.setTimeout(
      () => setInput((current) => filterHealthRuns(current, end, { search: value })),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [search, input.search, end]);
  const clear = () => {
    if (isRuns) {
      setSearch("");
      filter({ search: undefined, signal: undefined, bucket: undefined });
    } else {
      setIssueSearch("");
      setState("all");
    }
  };
  function refresh() {
    if (!input.to && input.page === 1 && input.bucket === undefined) void query.refetch();
    else setInput({ ...input, page: 1, bucket: undefined, to: undefined });
  }
  const underline =
    "gap-1 sm:gap-2 rounded-none border-b-2 border-transparent px-0 sm:px-1 pb-3 text-sm sm:text-base data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none";
  const loading = !summary || query.isPlaceholderData;
  const empty = isRuns ? !summary?.runs.length : !matchingIssues.length;
  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b">
        <TabsList className="h-auto gap-2 bg-transparent p-0 sm:gap-6">
          <TabsTrigger value="runs" className={underline}>
            {t("agentHealth.runs")}
            {summary && <Badge variant="secondary">{summary.flagged}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="issues" className={underline}>
            {t("agentHealth.issues")}
            {summary && <Badge variant="secondary">{summary.issues.length}</Badge>}
          </TabsTrigger>
        </TabsList>
        <div className="ml-auto flex items-center gap-2 pb-1">
          {summary?.scannedAt && (
            <span className="mr-2 hidden text-xs text-muted-foreground md:block">
              {t("agentHealth.scanned", { time: stamp(summary.scannedAt) })}
            </span>
          )}
          {isRuns ? (
            <Picker
              label={t("agentHealth.range")}
              value={String(input.days)}
              options={{
                1: t("agentHealth.ranges.1"),
                7: t("agentHealth.ranges.7"),
                30: t("agentHealth.ranges.30"),
              }}
              onChange={(value) =>
                setInput({
                  ...input,
                  page: 1,
                  days: Number(value) as HealthOverviewInput["days"],
                  bucket: undefined,
                  to: undefined,
                })
              }
            />
          ) : (
            <span className="text-xs text-muted-foreground">{t("agentHealth.allTime")}</span>
          )}
          <Button
            size="icon"
            variant="outline"
            disabled={query.isFetching}
            onClick={refresh}
            title={t("agentHealth.refresh")}
            aria-label={t("agentHealth.refresh")}
          >
            <ArrowClockwise className={cn(query.isFetching && "animate-spin")} />
          </Button>
        </div>
      </div>
      {isRuns && summary && (
        <Overview
          summary={summary}
          selected={input.bucket}
          onSelect={(bucket) => filter({ bucket })}
        />
      )}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative min-w-36 flex-1 sm:max-w-80">
          <MagnifyingGlass className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            maxLength={120}
            value={isRuns ? search : issueSearch}
            aria-label={t(isRuns ? "agentHealth.searchRuns" : "agentHealth.searchIssues")}
            placeholder={t(isRuns ? "agentHealth.searchRuns" : "agentHealth.searchIssues")}
            onChange={(e) => (isRuns ? setSearch : setIssueSearch)(e.target.value)}
            className="h-9 rounded-lg pl-9 text-sm"
          />
        </div>
        {isRuns ? (
          <Picker
            label={t("agentHealth.reason")}
            value={input.signal ?? "all"}
            onChange={(value) =>
              filter({ signal: value === "all" ? undefined : (value as HealthSignal) })
            }
            options={{
              all: t("agentHealth.allSignals"),
              ...Object.fromEntries(
                healthSignalSchema.options.map((key) => [key, t(`agentHealth.signals.${key}`)]),
              ),
            }}
          />
        ) : (
          <Picker
            label={t("agentHealth.state")}
            value={state}
            onChange={setState}
            options={{ all: t("agentHealth.allStates"), ...states }}
          />
        )}
        {!loading && (
          <div aria-live="polite" className="ml-auto hidden text-xs text-muted-foreground sm:block">
            {isRuns
              ? t("agentHealth.matchingRuns", { count: summary.matches })
              : t("agentHealth.matchingIssues", { count: matchingIssues.length })}
          </div>
        )}
      </div>
      {isRuns && bucket && (
        <Button
          size="sm"
          className="h-auto max-w-full whitespace-normal"
          variant="secondary"
          onClick={() => filter({ bucket: undefined })}
        >
          {stamp(bucket.start)} – {stamp(bucket.end)}　{t("agentHealth.clearBucket")} ×
        </Button>
      )}
      {loading ? (
        <HealthReadState retry={query.isError ? () => void query.refetch() : undefined} />
      ) : (
        <>
          <TabsContent value="runs">
            {!!summary.runs.length && (
              <RunList rows={summary.runs} onOpen={(run) => setSelected({ run, passed: false })} />
            )}
            <HealthPager
              page={input.page}
              matches={summary.matches}
              onChange={(page) => filter({ page })}
            />
          </TabsContent>
          <TabsContent value="issues">
            {!!matchingIssues.length && <IssueList rows={matchingIssues} onOpen={setIssueId} />}
          </TabsContent>
          {empty && (
            <div className="space-y-3 rounded-xl border py-12 text-center text-sm text-muted-foreground">
              {isRuns && !summary.flagged ? (
                t(summary.total ? "agentHealth.noSignals" : "agentHealth.noRuns")
              ) : !isRuns && !summary.issues.length ? (
                t("agentHealth.noIssues")
              ) : (
                <>
                  <p>{t("agentHealth.noMatch")}</p>
                  <Button variant="outline" size="sm" onClick={clear}>
                    {t("agentHealth.clear")}
                  </Button>
                </>
              )}
            </div>
          )}
        </>
      )}
      {issueId && (
        <HealthIssueSheet
          key={issueId}
          userId={userId}
          issueId={issueId}
          onClose={() => setIssueId(undefined)}
          onRun={(run, passed) => setSelected({ run, passed })}
        />
      )}
      {selected && (
        <AgentRunDetailSheet
          userId={userId}
          runId={selected.run.id}
          onOpenChange={(open) => {
            if (!open) setSelected(undefined);
          }}
          context={
            <div className="mx-5 mb-3 space-y-1 rounded-lg bg-muted px-3 py-2 text-sm">
              {selected.passed ? (
                <div className="flex items-center gap-2">
                  <CheckCircle className="size-4 text-primary" />
                  {t("agentHealth.check")}
                  <Button
                    variant="link"
                    size="sm"
                    className="ml-auto"
                    onClick={() => setSelected(undefined)}
                  >
                    {t("agentHealth.back")}
                  </Button>
                </div>
              ) : (
                selected.run.hits.map((hit) => (
                  <div key={hit.issueId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <WarningCircle className="size-4 text-primary" />
                    <SignalLabel signal={hit.signal} />
                    <span className="break-all text-xs">{evidence(hit)}</span>
                    <Button
                      variant="link"
                      size="sm"
                      className="ml-auto h-7 px-0"
                      onClick={() => {
                        setSelected(undefined);
                        setIssueId(hit.issueId);
                      }}
                    >
                      {t(hit.issueId === issueId ? "agentHealth.back" : "agentHealth.related")}
                      <CaretRight />
                    </Button>
                  </div>
                ))
              )}
              {selected.run.hits.some((hit) => hit.signal === "repeat") && (
                <p className="text-xs text-muted-foreground">{t("agentHealth.repeatHint")}</p>
              )}
            </div>
          }
        />
      )}
    </Tabs>
  );
}
