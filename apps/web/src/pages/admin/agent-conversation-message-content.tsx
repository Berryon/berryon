import type { AdminAgentConversationMessage } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Badge } from "@/components/ui/badge";
import { keyedMessageSegments } from "@/lib/list-keys";

type MessageSegment = AdminAgentConversationMessage["content"][number];

function GenerationResult({
  segment,
}: {
  segment: Extract<MessageSegment, { type: "generation_task" }>;
}) {
  if (!segment.results || segment.results.length === 0) return null;

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {segment.results.map((result) => (
        <li key={result.mediaId} className="overflow-hidden rounded-lg border bg-background">
          {result.mediaType === "image" ? (
            <CdnImage
              src={result.url}
              alt={segment.prompt ?? segment.name ?? ""}
              className="aspect-square w-full bg-muted object-contain"
            />
          ) : (
            // biome-ignore lint/a11y/useMediaCaption: generated videos do not include caption tracks.
            <video
              src={result.url}
              controls
              crossOrigin="anonymous"
              preload="metadata"
              className="aspect-video w-full bg-muted object-contain"
            />
          )}
          <p className="break-all border-t px-3 py-2 font-mono text-[11px] text-muted-foreground">
            {result.mediaType} · {result.mediaId}
            {result.width !== undefined && result.height !== undefined
              ? ` · ${result.width}×${result.height}`
              : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

function MessageSegmentView({ segment }: { segment: MessageSegment }) {
  const { t } = useTranslation("admin");

  switch (segment.type) {
    case "text":
      return (
        <p className="whitespace-pre-wrap wrap-break-word text-sm leading-6">{segment.content}</p>
      );
    case "action":
      return (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
          <span className="text-sm font-medium">{segment.action.label}</span>
          <Badge variant="outline">{segment.action.status}</Badge>
        </div>
      );
    case "question":
      return (
        <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">
              {t("agentConversations.detail.question.title")}
            </span>
            <Badge variant="outline">
              {t(`agentConversations.detail.question.${segment.question.status}`)}
            </Badge>
          </div>
          <p className="whitespace-pre-wrap wrap-break-word text-sm">
            {segment.question.question.prompt}
          </p>
        </div>
      );
    case "references":
      return (
        <div className="rounded-lg border bg-muted/30 p-3">
          <p className="text-xs font-medium text-muted-foreground">
            {t("agentConversations.projects.detail.referenceCount", {
              count: segment.items.length,
            })}
          </p>
          <ul className="mt-2 space-y-1 text-xs">
            {segment.items.map((item) => (
              <li key={item.id}>{item.label ?? item.id}</li>
            ))}
          </ul>
        </div>
      );
    case "generation_task":
      return (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">
              {segment.name ?? t("agentConversations.detail.generationTask")}
            </span>
            <Badge variant="outline">{segment.status}</Badge>
          </div>
          {segment.prompt ? <p className="whitespace-pre-wrap text-sm">{segment.prompt}</p> : null}
          {segment.error ? <p className="text-sm text-destructive">{segment.error}</p> : null}
          <GenerationResult segment={segment} />
        </div>
      );
  }
}

export function AgentConversationMessageContent({
  content,
}: {
  content: AdminAgentConversationMessage["content"];
}) {
  if (content.length === 0) return <p className="text-sm text-muted-foreground">—</p>;

  return (
    <div className="space-y-3">
      {keyedMessageSegments(content).map(({ item: segment, key }) => (
        <MessageSegmentView key={key} segment={segment} />
      ))}
    </div>
  );
}
