import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatCount, formatDateTime } from "@/i18n/format";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api, unwrap } from "@/lib/api";
import { ArrowSquareOut, WarningCircle } from "@phosphor-icons/react";
import type {
  AdminAgentConversationProjectDetail,
  AdminAgentConversationToolFilter,
} from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type AgentProjectConversationTurn,
  buildProjectConversationTurns,
  formatAgentDuration,
  getAgentRunStatusVariant,
} from "./agent-conversation-format";
import { AgentConversationMessageContent } from "./agent-conversation-message-content";

type Language = "en" | "zh-CN";
type ProjectMessage = AdminAgentConversationProjectDetail["messages"][number];

const ALL_TOOLS = "all";
const TOOL_FILTER_OPTIONS: Array<typeof ALL_TOOLS | AdminAgentConversationToolFilter> = [
  "all",
  "no_tools",
  "generate_image",
  "generate_video",
  "create_character",
];

function ConversationMessageRow({
  message,
  language,
  inferred,
}: {
  message: ProjectMessage;
  language: Language;
  inferred: boolean;
}) {
  const { t } = useTranslation("admin");
  return (
    <div className="grid gap-2 border-t border-border/80 px-4 py-3 first:border-t-0 sm:grid-cols-[5rem_minmax(0,1fr)]">
      <div className="flex items-start justify-between gap-2 sm:block">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t(`agentConversations.detail.roles.${message.role}`)}
          </span>
          {inferred ? (
            <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
              {t("agentConversations.projects.detail.inferredLink")}
            </Badge>
          ) : null}
        </div>
        <time className="text-[11px] text-muted-foreground sm:hidden">
          {formatDateTime(message.createdAt, language)}
        </time>
      </div>
      <div className="min-w-0">
        <div className="mb-1 hidden justify-end sm:flex">
          <time className="text-[11px] text-muted-foreground">
            {formatDateTime(message.createdAt, language)}
          </time>
        </div>
        <AgentConversationMessageContent content={message.content} />
      </div>
    </div>
  );
}

function ConversationTurn({
  turn,
  turnNumber,
  language,
  onViewRun,
}: {
  turn: AgentProjectConversationTurn;
  turnNumber: number;
  language: Language;
  onViewRun: (runId: string) => void;
}) {
  const { t } = useTranslation("admin");
  const run = turn.run;

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 bg-muted/20 px-4 py-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">
              {run
                ? t("agentConversations.projects.detail.turn", { number: turnNumber })
                : t("agentConversations.projects.detail.unlinked")}
            </span>
            <time className="text-xs text-muted-foreground">
              {formatDateTime(turn.occurredAt, language)}
            </time>
            {run ? (
              <>
                <Badge variant={getAgentRunStatusVariant(run.status)}>
                  {t(`agentConversations.status.${run.status}`)}
                </Badge>
                {run.anomalyCount > 0 ? (
                  <Badge variant="destructive">
                    {t("agentConversations.projects.detail.anomalies", {
                      count: run.anomalyCount,
                    })}
                  </Badge>
                ) : null}
              </>
            ) : null}
          </div>

          {run ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              <span className="font-mono">{run.model ?? t("agentConversations.unknown")}</span>
              <span>{formatAgentDuration(run.durationMs)}</span>
              {run.toolNames.map((toolName) => (
                <span key={toolName} className="font-mono">
                  {toolName}
                </span>
              ))}
            </div>
          ) : (
            <p className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
              <WarningCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {t("agentConversations.projects.detail.unlinkedDescription")}
            </p>
          )}
        </div>

        {run ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 shrink-0 gap-1.5"
            onClick={() => onViewRun(run.id)}
          >
            {t("agentConversations.projects.detail.inspectRun")}
            <ArrowSquareOut className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </header>

      <div>
        {turn.messages.length > 0 ? (
          turn.messages.map((message) => (
            <ConversationMessageRow
              key={message.id}
              message={message}
              language={language}
              inferred={turn.inferredMessageIds.includes(message.id)}
            />
          ))
        ) : (
          <p className="border-t border-border/80 px-4 py-5 text-center text-sm text-muted-foreground">
            {t("agentConversations.projects.detail.noLinkedMessages")}
          </p>
        )}
      </div>
    </article>
  );
}

export function AgentConversationProjectDetailSheet({
  projectId,
  userId,
  onOpenChange,
  onViewRun,
}: {
  projectId: string | null;
  userId: string | undefined;
  onOpenChange: (open: boolean) => void;
  onViewRun: (runId: string) => void;
}) {
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [toolFilter, setToolFilter] = useState<typeof ALL_TOOLS | AdminAgentConversationToolFilter>(
    ALL_TOOLS,
  );
  const {
    data: detail,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: adminQueryKeys.agentConversationProjectDetail(userId, projectId, toolFilter),
    queryFn: () =>
      unwrap(
        api.api.admin["agent-conversations"]["project-detail"].$post({
          json: {
            projectId: projectId!,
            ...(toolFilter !== ALL_TOOLS ? { toolFilter } : {}),
          },
        }),
      ),
    enabled: Boolean(userId) && Boolean(projectId),
  });

  let body: ReactNode = null;
  if (isLoading) {
    body = (
      <p
        className="flex flex-1 items-center justify-center text-sm text-muted-foreground"
        aria-live="polite"
      >
        {t("agentConversations.projects.detail.loading")}
      </p>
    );
  } else if (isError) {
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <p className="text-sm text-destructive">
          {t("agentConversations.projects.detail.fetchFailed")}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
          {t("agentConversations.retry")}
        </Button>
      </div>
    );
  } else if (detail) {
    const turns = buildProjectConversationTurns(detail, toolFilter === ALL_TOOLS);
    body = (
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
            <div className="max-w-2xl space-y-1">
              <h3 className="text-sm font-semibold">
                {t("agentConversations.projects.detail.timeline")}
              </h3>
              <p className="text-xs leading-5 text-muted-foreground">
                {t("agentConversations.projects.detail.relationship")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("agentConversations.projects.detail.overview", {
                  turns: formatCount(detail.runs.length, language),
                })}
              </p>
            </div>

            <div className="w-64 space-y-1.5">
              <Label id="agent-project-tools-label" className="text-xs text-muted-foreground">
                {t("agentConversations.projects.detail.filter")}
              </Label>
              <Select
                value={toolFilter}
                onValueChange={(value: typeof ALL_TOOLS | AdminAgentConversationToolFilter) => {
                  setToolFilter(value);
                }}
              >
                <SelectTrigger
                  aria-labelledby="agent-project-tools-label"
                  className="bg-background"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TOOL_FILTER_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {t(`agentConversations.filters.toolOptions.${option}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {turns.length > 0 ? (
            <div className="space-y-3">
              {turns.map((turn, index) => (
                <ConversationTurn
                  key={turn.id}
                  turn={turn}
                  turnNumber={index + 1}
                  language={language}
                  onViewRun={onViewRun}
                />
              ))}
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {t("agentConversations.projects.detail.noTurns")}
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <Sheet open={Boolean(projectId)} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,72rem)]">
        <SheetHeader className="border-b border-border px-5 pb-4 pt-5 text-left">
          <SheetTitle>
            {detail ? detail.project.name : t("agentConversations.projects.detail.title")}
          </SheetTitle>
          <SheetDescription className="truncate">
            {detail
              ? `${t("agentConversations.projects.detail.title")} · ${detail.user.name} · ${
                  detail.user.email
                }`
              : projectId}
          </SheetDescription>
        </SheetHeader>
        {body}
      </SheetContent>
    </Sheet>
  );
}
