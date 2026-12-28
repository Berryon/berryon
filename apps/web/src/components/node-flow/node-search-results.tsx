import {
  ImageIcon,
  QueueIcon,
  TextTIcon,
  VideoCameraIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import {
  getNodeFlowSearchThumbnail,
  type NodeFlowNodeType,
  type NodeFlowSearchResult,
  splitNodeSearchMatch,
} from "@/lib/node-flow-search";
import { LibraryThumbnail } from "./library-media";

const TYPE_ICONS = {
  image: ImageIcon,
  video: VideoCameraIcon,
  text: TextTIcon,
  audio: WaveformIcon,
  playlist: QueueIcon,
} satisfies Record<NodeFlowNodeType, typeof ImageIcon>;

/** Highlights the matched parts of a result title or prompt snippet. */
function MatchText({ text, query }: { text: string; query: string }) {
  let offset = 0;
  return splitNodeSearchMatch(text, query).map((segment) => {
    const key = offset;
    offset += segment.text.length;
    if (segment.match)
      return (
        <span key={key} className="font-medium text-foreground">
          {segment.text}
        </span>
      );
    return <span key={key}>{segment.text}</span>;
  });
}

export interface NodeFlowSearchResultsProps {
  results: readonly NodeFlowSearchResult[];
  query: string;
  active: number;
  listId: string;
  onHover: (index: number) => void;
  onLocate: (result: NodeFlowSearchResult) => void;
}

/** Result list for the node search overlay (thumbnails + highlight + locate rows). */
export function NodeFlowSearchResults({
  results,
  query,
  active,
  listId,
  onHover,
  onLocate,
}: NodeFlowSearchResultsProps) {
  const { t } = useTranslation("nodeFlow");
  if (results.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-muted-foreground" role="status">
        {t("nodeSearch.empty")}
      </p>
    );
  }
  return (
    <div className="space-y-1" id={listId} role="listbox" aria-label={t("nodeSearch.title")}>
      {results.map((result, index) => {
        const type = result.node.type;
        const Icon = TYPE_ICONS[type];
        const title = result.node.title.trim() || t("nodeSearch.untitled");
        const snippet = result.promptSnippet ?? result.node.draft.prompt.trim();
        const thumbnail = getNodeFlowSearchThumbnail(result.node);
        return (
          <button
            key={result.node.id}
            id={`${listId}-option-${index}`}
            type="button"
            role="option"
            className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left aria-selected:bg-foreground/10"
            aria-selected={index === active}
            tabIndex={-1}
            title={t("nodeSearch.locate")}
            onMouseDown={(event) => event.preventDefault()}
            onPointerMove={() => onHover(index)}
            onClick={() => onLocate(result)}
          >
            <span
              className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-[6px] bg-muted text-muted-foreground"
              data-type={type}
              aria-hidden="true"
            >
              {thumbnail ? (
                <LibraryThumbnail small src={thumbnail.url} mediaType={thumbnail.kind} />
              ) : (
                <Icon className="size-4" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">
                <MatchText text={title} query={query} />
              </span>
              {snippet && (
                <span className="block truncate text-xs text-muted-foreground">
                  <MatchText text={snippet} query={query} />
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
