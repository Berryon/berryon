import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCount, formatDateTime } from "@/i18n/format";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { CaretLeft, CaretRight, MagnifyingGlass } from "@phosphor-icons/react";
import {
  AGENT_RUN_STATUSES,
  type AdminAgentConversationListInput,
  type AdminAgentConversationReviewStatus,
  type AdminAgentConversationSummary,
  type AgentRunStatus,
} from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAgentRunStatusVariant } from "./agent-conversation-format";
import { AgentRunDetailSheet } from "./agent-run-detail-sheet";

const PAGE_SIZE = 20;
const ALL_STATUSES = "all";
const ALL_REVIEWS = "all";
const STATUS_OPTIONS = AGENT_RUN_STATUSES;

type Filters = {
  search: string;
  status: typeof ALL_STATUSES | AgentRunStatus;
  reviewStatus: typeof ALL_REVIEWS | AdminAgentConversationReviewStatus;
  model: string;
  from: string;
  to: string;
};

const EMPTY_FILTERS: Filters = {
  search: "",
  status: ALL_STATUSES,
  reviewStatus: ALL_REVIEWS,
  model: "",
  from: "",
  to: "",
};

function toIsoDateTime(value: string): string | undefined {
  return value ? new Date(value).toISOString() : undefined;
}

function buildListInput(page: number, filters: Filters): AdminAgentConversationListInput {
  return {
    page,
    limit: PAGE_SIZE,
    ...(filters.search.trim() ? { search: filters.search.trim() } : {}),
    ...(filters.status !== ALL_STATUSES ? { status: filters.status } : {}),
    ...(filters.reviewStatus !== ALL_REVIEWS ? { reviewStatus: filters.reviewStatus } : {}),
    ...(filters.model.trim() ? { model: filters.model.trim() } : {}),
    ...(filters.from ? { from: toIsoDateTime(filters.from) } : {}),
    ...(filters.to ? { to: toIsoDateTime(filters.to) } : {}),
  };
}

function tokenTotal(run: AdminAgentConversationSummary): number {
  return (
    run.tokenUsage.inputTokens +
    run.tokenUsage.outputTokens +
    run.tokenUsage.cacheCreationInputTokens +
    run.tokenUsage.cacheReadInputTokens
  );
}

function formatDuration(durationMs: number, language: "en" | "zh-CN"): string {
  const locale = language === "zh-CN" ? "zh-CN" : "en-US";
  if (durationMs < 1000) {
    return new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "millisecond",
      unitDisplay: "short",
    }).format(durationMs);
  }
  if (durationMs < 60_000) {
    return new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "second",
      unitDisplay: "short",
      maximumFractionDigits: 1,
    }).format(durationMs / 1000);
  }
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "minute",
    unitDisplay: "short",
    maximumFractionDigits: 1,
  }).format(durationMs / 60_000);
}

function AgentConversationTableBody({
  runs,
  isLoading,
  isError,
  onRetry,
  onView,
}: {
  runs: AdminAgentConversationSummary[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onView: (runId: string) => void;
}) {
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  if (isLoading) {
    return (
      <TableRow>
        <TableCell colSpan={12} className="h-32 text-center text-muted-foreground">
          {t("agentConversations.loading")}
        </TableCell>
      </TableRow>
    );
  }

  if (isError) {
    return (
      <TableRow>
        <TableCell colSpan={12} className="h-32 text-center">
          <div className="space-y-3">
            <p className="text-sm text-destructive">{t("agentConversations.fetchFailed")}</p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {t("agentConversations.retry")}
            </Button>
          </div>
        </TableCell>
      </TableRow>
    );
  }

  if (!runs || runs.length === 0) {
    return (
      <TableRow>
        <TableCell colSpan={12} className="h-32 text-center text-muted-foreground">
          {t("agentConversations.empty")}
        </TableCell>
      </TableRow>
    );
  }

  return runs.map((run) => (
    <TableRow key={run.id}>
      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
        {formatDateTime(run.createdAt, language)}
      </TableCell>
      <TableCell>
        <div className="max-w-44">
          <p className="truncate font-medium" title={run.user.name}>
            {run.user.name}
          </p>
          <p className="truncate text-xs text-muted-foreground" title={run.user.email}>
            {run.user.email}
          </p>
        </div>
      </TableCell>
      <TableCell>
        <div className="flex max-w-40 items-center gap-1.5">
          <span className="truncate" title={run.project.name}>
            {run.project.name}
          </span>
          {run.project.deletedAt ? (
            <Badge variant="outline" className="shrink-0 px-1.5 py-0 font-normal">
              {t("agentConversations.deleted")}
            </Badge>
          ) : null}
        </div>
      </TableCell>
      <TableCell>
        <p
          className="line-clamp-2 text-xs leading-5"
          title={run.userMessagePreview ?? t("agentConversations.noPrompt")}
        >
          {run.userMessagePreview ?? t("agentConversations.noPrompt")}
        </p>
      </TableCell>
      <TableCell
        className="max-w-36 truncate font-mono text-xs"
        title={run.model ?? t("agentConversations.unknown")}
      >
        {run.model ?? t("agentConversations.unknown")}
      </TableCell>
      <TableCell>
        <Badge variant={getAgentRunStatusVariant(run.status)} className="whitespace-nowrap">
          {t(`agentConversations.status.${run.status}`)}
        </Badge>
      </TableCell>
      <TableCell className="text-right font-mono text-xs">{run.turnCount}</TableCell>
      <TableCell>
        <p
          className="max-w-36 truncate text-xs text-muted-foreground"
          title={run.toolNames.length > 0 ? run.toolNames.join(", ") : undefined}
        >
          {run.toolNames.length > 0 ? run.toolNames.join(", ") : "—"}
        </p>
      </TableCell>
      <TableCell className="text-right font-mono text-xs">
        {formatCount(tokenTotal(run), language)}
      </TableCell>
      <TableCell className="whitespace-nowrap text-right font-mono text-xs">
        {formatDuration(run.durationMs, language)}
      </TableCell>
      <TableCell>
        <Badge variant={run.review ? "secondary" : "outline"} className="whitespace-nowrap">
          {t(
            run.review
              ? "agentConversations.reviewStatus.reviewed"
              : "agentConversations.reviewStatus.unreviewed",
          )}
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          aria-label={t("agentConversations.viewRun", { id: run.id })}
          onClick={() => onView(run.id)}
        >
          {t("agentConversations.view")}
        </Button>
      </TableCell>
    </TableRow>
  ));
}

export function AgentConversationsPanel() {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [draftFilters, setDraftFilters] = useState<Filters>(EMPTY_FILTERS);
  const [activeFilters, setActiveFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const listInput = buildListInput(page, activeFilters);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: adminQueryKeys.agentConversationList(userId, listInput),
    queryFn: () =>
      unwrap(
        api.api.admin["agent-conversations"].list.$post({
          json: listInput,
        }),
      ),
    enabled: Boolean(userId),
  });

  const totalPages = Math.max(1, Math.ceil((data?.pagination.total ?? 0) / PAGE_SIZE));

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActiveFilters({ ...draftFilters });
    setPage(1);
  };

  const resetFilters = () => {
    setDraftFilters(EMPTY_FILTERS);
    setActiveFilters(EMPTY_FILTERS);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[minmax(14rem,2fr)_repeat(3,minmax(9rem,1fr))_repeat(2,minmax(11rem,1fr))_auto]"
        onSubmit={applyFilters}
      >
        <div className="space-y-1.5">
          <Label htmlFor="agent-run-search" className="text-xs text-muted-foreground">
            {t("agentConversations.filters.search")}
          </Label>
          <div className="relative">
            <MagnifyingGlass className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="agent-run-search"
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, search: event.target.value }))
              }
              placeholder={t("agentConversations.filters.searchPlaceholder")}
              className="h-9 rounded-md bg-background pl-9"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label id="agent-run-review-label" className="text-xs text-muted-foreground">
            {t("agentConversations.filters.review")}
          </Label>
          <Select
            value={draftFilters.reviewStatus}
            onValueChange={(reviewStatus: Filters["reviewStatus"]) =>
              setDraftFilters((current) => ({ ...current, reviewStatus }))
            }
          >
            <SelectTrigger aria-labelledby="agent-run-review-label" className="bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_REVIEWS}>
                {t("agentConversations.filters.allReviews")}
              </SelectItem>
              <SelectItem value="unreviewed">
                {t("agentConversations.reviewStatus.unreviewed")}
              </SelectItem>
              <SelectItem value="reviewed">
                {t("agentConversations.reviewStatus.reviewed")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label id="agent-run-status-label" className="text-xs text-muted-foreground">
            {t("agentConversations.filters.status")}
          </Label>
          <Select
            value={draftFilters.status}
            onValueChange={(status: Filters["status"]) =>
              setDraftFilters((current) => ({ ...current, status }))
            }
          >
            <SelectTrigger aria-labelledby="agent-run-status-label" className="bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_STATUSES}>
                {t("agentConversations.filters.allStatuses")}
              </SelectItem>
              {STATUS_OPTIONS.map((status) => (
                <SelectItem key={status} value={status}>
                  {t(`agentConversations.status.${status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="agent-run-model" className="text-xs text-muted-foreground">
            {t("agentConversations.filters.model")}
          </Label>
          <Input
            id="agent-run-model"
            value={draftFilters.model}
            onChange={(event) =>
              setDraftFilters((current) => ({ ...current, model: event.target.value }))
            }
            placeholder={t("agentConversations.filters.modelPlaceholder")}
            className="h-9 rounded-md bg-background"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="agent-run-from" className="text-xs text-muted-foreground">
            {t("agentConversations.filters.from")}
          </Label>
          <Input
            id="agent-run-from"
            type="datetime-local"
            value={draftFilters.from}
            onChange={(event) =>
              setDraftFilters((current) => ({ ...current, from: event.target.value }))
            }
            className="h-9 rounded-md bg-background px-3"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="agent-run-to" className="text-xs text-muted-foreground">
            {t("agentConversations.filters.to")}
          </Label>
          <Input
            id="agent-run-to"
            type="datetime-local"
            value={draftFilters.to}
            min={draftFilters.from || undefined}
            onChange={(event) =>
              setDraftFilters((current) => ({ ...current, to: event.target.value }))
            }
            className="h-9 rounded-md bg-background px-3"
          />
        </div>

        <div className="flex items-end gap-2">
          <Button type="submit" size="sm" className="h-9">
            {t("agentConversations.filters.apply")}
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={resetFilters}>
            {t("agentConversations.filters.reset")}
          </Button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <Table className="min-w-[1280px]">
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>{t("agentConversations.table.started")}</TableHead>
                <TableHead>{t("agentConversations.table.user")}</TableHead>
                <TableHead>{t("agentConversations.table.project")}</TableHead>
                <TableHead className="min-w-56">{t("agentConversations.table.prompt")}</TableHead>
                <TableHead>{t("agentConversations.table.model")}</TableHead>
                <TableHead>{t("agentConversations.table.status")}</TableHead>
                <TableHead className="text-right">{t("agentConversations.table.turns")}</TableHead>
                <TableHead>{t("agentConversations.table.tools")}</TableHead>
                <TableHead className="text-right">{t("agentConversations.table.tokens")}</TableHead>
                <TableHead className="text-right">
                  {t("agentConversations.table.duration")}
                </TableHead>
                <TableHead>{t("agentConversations.table.review")}</TableHead>
                <TableHead className="text-right">
                  {t("agentConversations.table.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <AgentConversationTableBody
                runs={data?.runs}
                isLoading={isLoading}
                isError={isError}
                onRetry={() => void refetch()}
                onView={setSelectedRunId}
              />
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t("agentConversations.pagination.total", {
            count: formatCount(data?.pagination.total ?? 0, language),
          })}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={page <= 1}
            aria-label={t("agentConversations.pagination.previous")}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            <CaretLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-20 text-center text-sm">
            {t("agentConversations.pagination.page", { page, total: totalPages })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={page >= totalPages}
            aria-label={t("agentConversations.pagination.next")}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            <CaretRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <AgentRunDetailSheet
        runId={selectedRunId}
        onOpenChange={(open) => {
          if (!open) setSelectedRunId(null);
        }}
      />
    </div>
  );
}
