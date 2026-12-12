import { Copy, DownloadSimple, Flag } from "@phosphor-icons/react";
import type { AdminAgentConversationDetail } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateTime } from "@/i18n/format";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api, unwrap } from "@/lib/api";
import {
  type AgentConversationTranscriptEntry,
  buildConversationTimeline,
  buildConversationTranscript,
  formatAgentDuration,
  getAgentRunStatusVariant,
  getPromptPreview,
  serializeSanitizedAgentConversationDetail,
} from "./agent-conversation-format";
import { AgentConversationMessageContent } from "./agent-conversation-message-content";
import { HealthWriteError } from "./agent-health-ui";
import { AgentRunProcessView } from "./agent-run-process-view";

type Language = "en" | "zh-CN";

type AgentRunDetailSheetProps = {
  runId: string | null;
  context?: ReactNode;
  review?: (run: AdminAgentConversationDetail["run"]) => ReactNode;
  userId: string | undefined;
  onOpenChange: (open: boolean) => void;
};

function ReadonlyJson({ value, className = "" }: { value: unknown; className?: string }) {
  return (
    <pre
      className={`overflow-x-auto whitespace-pre-wrap wrap-break-word rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-5 text-muted-foreground ${className}`}
    >
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function TranscriptView({
  entries,
  language,
}: {
  entries: AgentConversationTranscriptEntry[];
  language: Language;
}) {
  const { t } = useTranslation("admin");
  if (entries.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {t("agentConversations.detail.noMessages")}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {entries.map((entry) => (
        <article key={entry.id} className="space-y-2 rounded-xl border border-border bg-card p-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t(`agentConversations.detail.roles.${entry.role}`)}
              </span>
              {entry.source === "event_fallback" ? (
                <Badge variant="outline">{t("agentConversations.detail.historicalFallback")}</Badge>
              ) : null}
            </div>
            <time className="text-xs text-muted-foreground">
              {formatDateTime(entry.createdAt, language)}
            </time>
          </header>
          <AgentConversationMessageContent content={entry.content} />
        </article>
      ))}
    </div>
  );
}

function GenerationEvidence({
  segments,
}: {
  segments: AdminAgentConversationDetail["generationTasks"];
}) {
  if (segments.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {segments.map((segment) => (
        <AgentConversationMessageContent key={segment.taskId} content={[segment]} />
      ))}
    </div>
  );
}

function RunSummary({
  detail,
  language,
}: {
  detail: AdminAgentConversationDetail;
  language: Language;
}) {
  const { t } = useTranslation("admin");
  const prompt = getPromptPreview(detail.userMessage?.content) ?? detail.run.userMessagePreview;

  return (
    <div className="space-y-3 border-b border-border px-5 pb-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={getAgentRunStatusVariant(detail.run.status)}>
          {t(`agentConversations.status.${detail.run.status}`)}
        </Badge>
        <span className="font-mono text-xs text-muted-foreground">
          {detail.run.model ?? t("agentConversations.unknown")}
        </span>
        {detail.run.project.deletedAt ? (
          <Badge variant="outline">{t("agentConversations.deleted")}</Badge>
        ) : null}
        {detail.run.anomalyCount > 0 ? (
          <Badge variant="destructive">
            {t("agentConversations.projects.detail.anomalies", {
              count: detail.run.anomalyCount,
            })}
          </Badge>
        ) : null}
      </div>
      <dl className="grid gap-x-5 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">{t("agentConversations.detail.user")}</dt>
          <dd
            className="truncate font-medium"
            title={`${detail.run.user.name} · ${detail.run.user.email}`}
          >
            {detail.run.user.name} · {detail.run.user.email}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("agentConversations.detail.project")}</dt>
          <dd className="truncate font-medium" title={detail.run.project.name}>
            {detail.run.project.name}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("agentConversations.detail.started")}</dt>
          <dd className="font-medium">{formatDateTime(detail.run.createdAt, language)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("agentConversations.detail.duration")}</dt>
          <dd className="font-mono font-medium">{formatAgentDuration(detail.run.durationMs)}</dd>
        </div>
        {detail.run.version && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">{t("agentHealth.runVersion")}</dt>
            <dd className="break-all font-mono select-all">{detail.run.version}</dd>
          </div>
        )}
        {detail.run.requestId ? (
          <div>
            <dt className="text-muted-foreground">{t("agentConversations.detail.requestId")}</dt>
            <dd className="truncate font-mono font-medium" title={detail.run.requestId}>
              {detail.run.requestId}
            </dd>
          </div>
        ) : null}
      </dl>
      {prompt ? (
        <p className="line-clamp-2 text-sm leading-6" title={prompt}>
          {prompt}
        </p>
      ) : null}
    </div>
  );
}

function RunActions({ runId, userId }: { runId: string; userId: string }) {
  const { t } = useTranslation("admin");
  const client = useQueryClient();
  const flag = useMutation({
    mutationFn: (signal: "delivery" | "repeat") =>
      unwrap(api.api.admin["agent-health"].flag.$post({ json: { runId, signal } })),
    onSuccess: async () => {
      toast.success(t("agentHealth.flaggedRun"));
      await client.invalidateQueries({ queryKey: adminQueryKeys.agentHealthRoot(userId) });
    },
  });
  async function copy() {
    try {
      await navigator.clipboard.writeText(runId);
      toast.success(t("agentHealth.copied"));
    } catch {
      toast.error(t("agentHealth.copyFailed"));
    }
  }
  return (
    <div>
      <div className="flex flex-wrap gap-1">
        <Button type="button" size="sm" variant="ghost" title={runId} onClick={copy}>
          <Copy />
          {t("agentHealth.copy")}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="outline" disabled={flag.isPending}>
              <Flag />
              {t("agentHealth.flag")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {(["delivery", "repeat"] as const).map((signal) => (
              <DropdownMenuItem key={signal} onSelect={() => flag.mutate(signal)}>
                {t(`agentHealth.signals.${signal}`)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <HealthWriteError error={flag.error} />
    </div>
  );
}

export function AgentRunDetailSheet({
  runId,
  userId,
  onOpenChange,
  context,
  review,
}: AgentRunDetailSheetProps) {
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const {
    data: detail,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: adminQueryKeys.agentConversationDetail(userId, runId),
    enabled: Boolean(runId && userId),
    ...(review ? { staleTime: 0, refetchOnWindowFocus: false } : {}),
    queryFn: () => {
      if (!runId) throw new Error("Run ID is required");
      return unwrap(api.api.admin["agent-conversations"].detail.$post({ json: { runId } }));
    },
  });

  const transcript = detail ? buildConversationTranscript(detail) : [];
  const transcriptTaskIds = new Set(
    transcript.flatMap((entry) =>
      entry.content.flatMap((segment) =>
        segment.type === "generation_task" ? [segment.taskId] : [],
      ),
    ),
  );
  const additionalGenerationTasks =
    detail?.generationTasks.filter((segment) => !transcriptTaskIds.has(segment.taskId)) ?? [];
  const timeline = detail ? buildConversationTimeline(detail.events, detail.steps) : [];
  const serialized = detail ? serializeSanitizedAgentConversationDetail(detail) : null;

  const copyJson = async () => {
    if (!serialized) return;
    try {
      await navigator.clipboard.writeText(serialized.content);
      toast.success(t("agentConversations.detail.copySuccess"));
    } catch {
      toast.error(t("agentConversations.detail.copyFailed"));
    }
  };

  const downloadJson = () => {
    if (!serialized) return;
    try {
      const url = URL.createObjectURL(
        new Blob([serialized.content], { type: "application/json;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = serialized.filename;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(t("agentConversations.detail.downloadSuccess"));
    } catch {
      toast.error(t("agentConversations.detail.downloadFailed"));
    }
  };

  let sheetBody: ReactNode = null;
  if (isLoading || (review && isFetching)) {
    sheetBody = (
      <p
        className="flex flex-1 items-center justify-center text-sm text-muted-foreground"
        aria-live="polite"
      >
        {t("agentConversations.detail.loading")}
      </p>
    );
  } else if (isError || (detail && detail.run.id !== runId)) {
    sheetBody = (
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <p className="text-sm text-destructive">{t("agentConversations.detail.fetchFailed")}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
          {t("agentConversations.retry")}
        </Button>
      </div>
    );
  } else if (detail) {
    sheetBody = (
      <>
        <div className="max-h-[40dvh] shrink-0 overflow-y-auto">
          {context}
          <RunSummary detail={detail} language={language} />
        </div>
        <Tabs defaultValue="overview" className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border px-5 py-3">
            <TabsList className="h-auto max-w-full justify-start overflow-x-auto">
              <TabsTrigger value="overview">
                {t("agentConversations.detail.tabs.overview")}
              </TabsTrigger>
              <TabsTrigger value="process">
                {t("agentConversations.detail.tabs.process")}
              </TabsTrigger>
              <TabsTrigger value="raw">{t("agentConversations.detail.tabs.rawData")}</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="overview" className="mt-0 min-h-0 flex-1 overflow-y-auto p-5">
            <div className="mx-auto max-w-4xl space-y-6">
              <section className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold">
                    {t("agentConversations.detail.overview.conversation")}
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t("agentConversations.detail.overview.conversationDescription")}
                  </p>
                </div>
                <TranscriptView entries={transcript} language={language} />
              </section>
              {additionalGenerationTasks.length > 0 ? (
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold">
                    {t("agentConversations.detail.overview.generatedResults")}
                  </h3>
                  <GenerationEvidence segments={additionalGenerationTasks} />
                </section>
              ) : null}
            </div>
          </TabsContent>
          <TabsContent value="process" className="mt-0 min-h-0 flex-1 overflow-y-auto p-5">
            <AgentRunProcessView items={timeline} language={language} />
          </TabsContent>
          <TabsContent value="raw" className="mt-0 min-h-0 flex-1 overflow-y-auto p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
                {t("agentConversations.detail.rawDescription")}
              </p>
              <div className="flex shrink-0 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() => void copyJson()}
                >
                  <Copy className="h-4 w-4" />
                  {t("agentConversations.detail.copyJson")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={downloadJson}
                >
                  <DownloadSimple className="h-4 w-4" />
                  {t("agentConversations.detail.downloadJson")}
                </Button>
              </div>
            </div>
            <ReadonlyJson value={detail} />
          </TabsContent>
        </Tabs>
        {review?.(detail.run)}
      </>
    );
  }

  return (
    <Sheet open={Boolean(runId)} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,72rem)]">
        <SheetHeader className="px-5 pb-3 pt-5 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-7">
            <SheetTitle>{t("agentConversations.detail.title")}</SheetTitle>
            {!review && detail && detail.run.id === runId && userId && (
              <RunActions key={detail.run.id} runId={detail.run.id} userId={userId} />
            )}
          </div>
          <SheetDescription className="text-xs">
            {runId
              ? t("agentConversations.detail.description", { id: runId.slice(0, 8) })
              : t("agentConversations.detail.noRun")}
          </SheetDescription>
        </SheetHeader>

        {sheetBody}
      </SheetContent>
    </Sheet>
  );
}
