import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { CaretLeft, CaretRight, MagnifyingGlass, WarningCircle } from "@phosphor-icons/react";
import type { AdminAgentConversationProjectSummary } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAgentRunStatusVariant } from "./agent-conversation-format";

const PAGE_SIZE = 20;

function AgentConversationProjectTableBody({
  projects,
  isLoading,
  isError,
  onRetry,
  onView,
}: {
  projects: AdminAgentConversationProjectSummary[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onView: (projectId: string) => void;
}) {
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  if (isLoading) {
    return (
      <TableRow>
        <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
          {t("agentConversations.projects.loading")}
        </TableCell>
      </TableRow>
    );
  }

  if (isError) {
    return (
      <TableRow>
        <TableCell colSpan={7} className="h-32 text-center">
          <div className="space-y-3">
            <p className="text-sm text-destructive">
              {t("agentConversations.projects.fetchFailed")}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {t("agentConversations.retry")}
            </Button>
          </div>
        </TableCell>
      </TableRow>
    );
  }

  if (!projects || projects.length === 0) {
    return (
      <TableRow>
        <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
          {t("agentConversations.projects.empty")}
        </TableCell>
      </TableRow>
    );
  }

  return projects.map((project) => (
    <TableRow key={project.projectId}>
      <TableCell>
        <div className="flex max-w-52 items-center gap-1.5">
          <span className="truncate font-medium" title={project.name}>
            {project.name}
          </span>
          {project.deletedAt ? (
            <Badge variant="outline" className="shrink-0 px-1.5 py-0 font-normal">
              {t("agentConversations.deleted")}
            </Badge>
          ) : null}
        </div>
      </TableCell>
      <TableCell>
        <div className="max-w-44">
          <p className="truncate font-medium" title={project.user.name}>
            {project.user.name}
          </p>
          <p className="truncate text-xs text-muted-foreground" title={project.user.email}>
            {project.user.email}
          </p>
        </div>
      </TableCell>
      <TableCell>
        <p
          className="line-clamp-2 max-w-80 text-sm leading-5 text-muted-foreground"
          title={project.latestUserMessagePreview ?? undefined}
        >
          {project.latestUserMessagePreview ?? "—"}
        </p>
      </TableCell>
      <TableCell className="text-right font-mono text-xs">
        {project.conversationTurnCount}
      </TableCell>
      <TableCell>
        {project.attentionCount > 0 ? (
          <Badge variant="destructive" className="gap-1 whitespace-nowrap">
            <WarningCircle className="h-3.5 w-3.5" />
            {project.attentionCount}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <div className="space-y-1">
          {project.latestTurnStatus ? (
            <Badge
              variant={getAgentRunStatusVariant(project.latestTurnStatus)}
              className="whitespace-nowrap"
            >
              {t(`agentConversations.status.${project.latestTurnStatus}`)}
            </Badge>
          ) : null}
          <p className="whitespace-nowrap text-xs text-muted-foreground">
            {project.lastActivityAt ? formatDateTime(project.lastActivityAt, language) : "—"}
          </p>
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          aria-label={t("agentConversations.projects.viewProject", {
            name: project.name,
          })}
          onClick={() => onView(project.projectId)}
        >
          {t("agentConversations.view")}
        </Button>
      </TableCell>
    </TableRow>
  ));
}

export function AgentConversationProjectsPanel({
  userId,
  onViewProject,
}: {
  userId: string | undefined;
  onViewProject: (projectId: string) => void;
}) {
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [searchDraft, setSearchDraft] = useState("");
  const [searchActive, setSearchActive] = useState("");
  const [page, setPage] = useState(1);
  const listInput = {
    page,
    limit: PAGE_SIZE,
    ...(searchActive.trim() ? { search: searchActive.trim() } : {}),
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: adminQueryKeys.agentConversationProjectsList(userId, listInput),
    queryFn: () =>
      unwrap(
        api.api.admin["agent-conversations"].projects.$post({
          json: listInput,
        }),
      ),
    enabled: Boolean(userId),
  });

  const totalPages = Math.max(1, Math.ceil((data?.pagination.total ?? 0) / PAGE_SIZE));

  const applySearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchActive(searchDraft);
    setPage(1);
  };

  const resetSearch = () => {
    setSearchDraft("");
    setSearchActive("");
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-2"
        onSubmit={applySearch}
      >
        <div className="space-y-1.5">
          <Label htmlFor="agent-project-search" className="text-xs text-muted-foreground">
            {t("agentConversations.filters.search")}
          </Label>
          <div className="relative">
            <MagnifyingGlass className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="agent-project-search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={t("agentConversations.projects.searchPlaceholder")}
              className="h-9 rounded-md bg-background pl-9"
            />
          </div>
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit" size="sm" className="h-9">
            {t("agentConversations.filters.apply")}
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={resetSearch}>
            {t("agentConversations.filters.reset")}
          </Button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <Table className="min-w-[1100px]">
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>{t("agentConversations.projects.table.project")}</TableHead>
                <TableHead>{t("agentConversations.projects.table.user")}</TableHead>
                <TableHead>{t("agentConversations.projects.table.latestRequest")}</TableHead>
                <TableHead className="text-right">
                  {t("agentConversations.projects.table.turns")}
                </TableHead>
                <TableHead>{t("agentConversations.projects.table.attention")}</TableHead>
                <TableHead>{t("agentConversations.projects.table.lastActivity")}</TableHead>
                <TableHead className="text-right">
                  {t("agentConversations.table.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <AgentConversationProjectTableBody
                projects={data?.projects}
                isLoading={isLoading}
                isError={isError}
                onRetry={() => void refetch()}
                onView={onViewProject}
              />
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t("agentConversations.projects.pagination.total", {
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
    </div>
  );
}
