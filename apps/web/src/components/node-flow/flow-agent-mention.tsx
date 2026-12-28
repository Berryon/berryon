import {
  FileTextIcon,
  ImageIcon,
  type Icon as PhosphorIcon,
  SpeakerHighIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import { type NodeFlowDocument, type NodeFlowNode, parseFlowMessage } from "@repo/shared";
import type { JSONContent } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import type { SerializedComposerDocument } from "@/components/canvas/chat-composer-document";
import type { CategorizedMentionItem } from "@/components/canvas/mention-list";
import { UserReferenceChip } from "@/components/canvas/user-reference-chip";
import { flowAgentPicture } from "@/lib/flow-agent-steps";
import { cn } from "@/lib/utils";

const KIND_ICONS: Record<NodeFlowNode["type"], PhosphorIcon> = {
  text: FileTextIcon,
  image: ImageIcon,
  video: VideoCameraIcon,
  audio: SpeakerHighIcon,
  playlist: VideoCameraIcon,
};

export function FlowAgentKindIcon({ type }: { type: NodeFlowNode["type"] }) {
  const Icon = KIND_ICONS[type];
  return <Icon className="h-3.5 w-3.5 text-muted-foreground" />;
}

export function useFlowAgentMentionItems(document: NodeFlowDocument): CategorizedMentionItem[] {
  const { t } = useTranslation("nodeFlow");
  return document.nodes
    .filter((node) => node.type !== "playlist")
    .map((node) => {
      const kindLabel = t(`media.${node.type === "playlist" ? "video" : node.type}`);
      return {
        id: node.id,
        name: node.title || kindLabel,
        type: "image",
        thumbnailUrl: flowAgentPicture(document, node.id) ?? "",
        category: "project",
        kindLabel,
        kindIcon: <FlowAgentKindIcon type={node.type} />,
      };
    });
}

export function flowAgentDraftDocument(message: string): JSONContent {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: parseFlowMessage(message).map((part) =>
          part.type === "text"
            ? { type: "text", text: part.text }
            : { type: "composerReference", attrs: { id: part.id, label: part.title } },
        ),
      },
    ],
  };
}

export function flowAgentDraftText(
  document: SerializedComposerDocument,
  token: (id: string, title: string) => string,
) {
  return document.content
    .map((segment) => {
      if (segment.type === "text") return segment.content;
      if (segment.type !== "references") return "";
      return segment.items.map(({ id, label }) => token(id, label ?? "")).join("");
    })
    .join("")
    .trim();
}

export function FlowAgentUserText({
  text,
  document,
  onLocate,
}: {
  text: string;
  document: NodeFlowDocument;
  onLocate: (nodeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  let offset = 0;
  return (
    <>
      {parseFlowMessage(text).map((part) => {
        const key = offset;
        offset += part.type === "text" ? part.text.length : part.id.length + part.title.length + 1;
        if (part.type === "text")
          return (
            <span key={key} className="whitespace-pre-wrap wrap-break-word">
              {part.text}
            </span>
          );
        const node = document.nodes.find((item) => item.id === part.id);
        const picture = node ? flowAgentPicture(document, node.id) : null;
        const isVideo = node?.type === "video" || node?.type === "playlist";
        return (
          <button
            key={key}
            type="button"
            disabled={!node}
            title={node ? undefined : t("flowAgent.mention.deleted")}
            data-flow-agent-mention={node ? "node" : "deleted"}
            onClick={() => onLocate(part.id)}
            className={cn(
              "inline-flex max-w-full rounded-[9px] align-middle focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              !node && "opacity-50",
            )}
          >
            <UserReferenceChip
              item={{
                id: part.id,
                source: "attached",
                label: node?.title || part.title,
                ...(picture && { url: picture }),
                ...((picture || node?.type === "image") && { mediaType: "image" }),
                ...(!picture && isVideo && { mediaType: "video" }),
              }}
            />
          </button>
        );
      })}
    </>
  );
}
