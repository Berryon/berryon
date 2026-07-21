import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCount, formatDateTime } from "@/i18n/format";
import { api, unwrap } from "@/lib/api";
import { Copy, DownloadSimple } from "@phosphor-icons/react";
import type {
  AdminAgentConversationDetail,
  AdminAgentConversationMessage,
  AdminAgentConversationStatus,
} from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  type AgentConversationTimelineItem,
  type AgentConversationTranscriptEntry,
  buildConversationTimeline,
  buildConversationTranscript,
  getPromptPreview,
  serializeSanitizedAgentConversationDetail,
} from "./agent-conversation-format";

type Language = "en" | "zh-CN";

type AgentRunDetailSheetProps = {
  runId: string | null;
  onOpenChange: (open: boolean) => void;
};

function statusVariant(status: AdminAgentConversationStatus) {
  if (status === "failed") return "destructive" as const;
  if (status === "running" || status === "waiting_for_confirmation") return "secondary" as const;
  return "outline" as const;
}

function ReadonlyJson({ value, className = "" }: { value: unknown; className?: string }) {
  return (
    <pre
      className={`overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-5 text-muted-foreground ${className}`}
    >
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function MessageSegmentView({
  segment,
}: {
  segment: AdminAgentConversationMessage["content"][number];
}) {
  const { t } = useTranslation("admin");

  switch (segment.type) {
    case "text":
      return <p className="whitespace-pre-wrap break-words text-sm leading-6">{segment.content}</p>;
    case "action":
      return (
        <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{segment.action.label}</span>
            <Badge variant="outline">{segment.action.status}</Badge>
          </div>
          <ReadonlyJson value={segment.action} className="bg-background" />
        </div>
      );
    case "references":
      return (
        <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("agentConversations.detail.references")}
          </p>
          <ul className="space-y-2">
            {segment.items.map((item) => (
              <li
                key={item.id}
                className="rounded-md border border-border bg-background p-2 text-xs"
              >
                <p className="font-medium">{item.label ?? item.id}</p>
                <p className="mt-1 font-mono text-muted-foreground">
                  {[item.source, item.mediaType, item.shapeId].filter(Boolean).join(" · ")}
                </p>
                {item.url ? (
                  <p className="mt-1 text-muted-foreground">
                    {t("agentConversations.detail.externalUrlNotLoaded")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      );
    case "generation_task":
      return (
        <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">
              {segment.name ?? t("agentConversations.detail.generationTask")}
            </span>
            <Badge variant="outline">{segment.status}</Badge>
            <span className="font-mono text-xs text-muted-foreground">{segment.taskId}</span>
          </div>
          {segment.prompt ? <p className="whitespace-pre-wrap text-sm">{segment.prompt}</p> : null}
          {segment.error ? <p className="text-sm text-destructive">{segment.error}</p> : null}
          {segment.results && segment.results.length > 0 ? (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {segment.results.map((result) => (
                <li key={result.mediaId} className="font-mono">
                  {result.mediaType} · {result.mediaId}
                  {result.width !== undefined && result.height !== undefined
                    ? ` · ${result.width}×${result.height}`
                    : ""}
                  {t("agentConversations.detail.mediaUrlNotLoaded")}
                </li>
              ))}
            </ul>
          ) : null}
          <ReadonlyJson
            value={{
              mediaType: segment.mediaType,
              aspectRatio: segment.aspectRatio,
              resultCount: segment.results?.length ?? 0,
            }}
            className="bg-background"
          />
        </div>
      );
  }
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
          <div className="space-y-3">
            {entry.content.map((segment, index) => (
              <MessageSegmentView key={`${entry.id}:${segment.type}:${index}`} segment={segment} />
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

function TimelineView({
  items,
  language,
}: {
  items: AgentConversationTimelineItem[];
  language: Language;
}) {
  const { t } = useTranslation("admin");
  if (items.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {t("agentConversations.detail.noTimeline")}
      </p>
    );
  }

  return (
    <ol className="space-y-3">
      {items.map((item) => {
        const recordLabel =
          item.kind === "event"
            ? item.record.type
            : t("agentConversations.detail.step", { turn: item.record.turnIndex + 1 });
        return (
          <li
            key={`${item.kind}:${item.id}`}
            className="rounded-xl border border-border bg-card p-4"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{t(`agentConversations.detail.kinds.${item.kind}`)}</Badge>
                <span className="font-mono text-xs font-medium">{recordLabel}</span>
              </div>
              <time className="text-xs text-muted-foreground">
                {formatDateTime(item.createdAt, language)}
              </time>
            </div>
            <ReadonlyJson value={item.record} />
          </li>
        );
      })}
    </ol>
  );
}

function RunSummary({
  detail,
  language,
}: { detail: AdminAgentConversationDetail; language: Language }) {
  const { t } = useTranslation("admin");
  const prompt = getPromptPreview(detail.userMessage?.content) ?? detail.run.userMessagePreview;
  const tokens = Object.values(detail.run.tokenUsage).reduce((total, count) => total + count, 0);

  return (
    <div className="space-y-3 border-b border-border px-5 pb-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={statusVariant(detail.run.status)}>
          {t(`agentConversations.status.${detail.run.status}`)}
        </Badge>
        <span className="font-mono text-xs text-muted-foreground">
          {detail.run.model ?? t("agentConversations.unknown")}
        </span>
        {detail.run.project.deletedAt ? (
          <Badge variant="outline">{t("agentConversations.deleted")}</Badge>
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
          <dt className="text-muted-foreground">{t("agentConversations.detail.tokens")}</dt>
          <dd className="font-mono font-medium">{formatCount(tokens, language)}</dd>
        </div>
      </dl>
      {prompt ? (
        <p className="line-clamp-2 text-sm leading-6" title={prompt}>
          {prompt}
        </p>
      ) : null}
    </div>
  );
}

export function AgentRunDetailSheet({ runId, onOpenChange }: AgentRunDetailSheetProps) {
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const {
    data: detail,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["admin", "agent-conversations", "detail", runId],
    enabled: Boolean(runId),
    queryFn: () => {
      if (!runId) throw new Error("Run ID is required");
      return unwrap(api.api.admin["agent-conversations"].detail.$post({ json: { runId } }));
    },
  });

  const transcript = detail ? buildConversationTranscript(detail) : [];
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
  if (isLoading) {
    sheetBody = (
      <p
        className="flex flex-1 items-center justify-center text-sm text-muted-foreground"
        aria-live="polite"
      >
        {t("agentConversations.detail.loading")}
      </p>
    );
  } else if (isError) {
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
        <RunSummary detail={detail} language={language} />
        <Tabs defaultValue="conversation" className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border px-5 py-3">
            <TabsList className="h-auto max-w-full justify-start overflow-x-auto">
              <TabsTrigger value="conversation">
                {t("agentConversations.detail.tabs.conversation")}
              </TabsTrigger>
              <TabsTrigger value="timeline">
                {t("agentConversations.detail.tabs.timeline")}
              </TabsTrigger>
              <TabsTrigger value="raw">{t("agentConversations.detail.tabs.rawJson")}</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="conversation" className="mt-0 min-h-0 flex-1 overflow-y-auto p-5">
            <TranscriptView entries={transcript} language={language} />
          </TabsContent>
          <TabsContent value="timeline" className="mt-0 min-h-0 flex-1 overflow-y-auto p-5">
            <TimelineView items={timeline} language={language} />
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
      </>
    );
  }

  return (
    <Sheet open={Boolean(runId)} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,72rem)]">
        <SheetHeader className="px-5 pb-3 pt-5 text-left">
          <SheetTitle>{t("agentConversations.detail.title")}</SheetTitle>
          <SheetDescription className="break-all font-mono text-xs">
            {runId ?? t("agentConversations.detail.noRun")}
          </SheetDescription>
        </SheetHeader>

        {sheetBody}
      </SheetContent>
    </Sheet>
  );
}
