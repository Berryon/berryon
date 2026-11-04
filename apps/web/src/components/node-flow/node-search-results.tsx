import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import {
  getNodeFlowSearchThumbnail,
  getNodeFlowSearchTypeLabelKey,
  type NodeFlowNodeType,
  type NodeFlowSearchResult,
  splitNodeSearchMatch,
} from "@/lib/node-flow-search";
import { nodeFlowVideoThumbnailUrl } from "@/lib/node-flow-video-thumbnail";
import { FlowIcon, type FlowIconName } from "./reference-icons";

const TYPE_ICONS: Record<NodeFlowNodeType, FlowIconName> = {
  image: "node-image",
  video: "node-video",
  text: "node-text",
  audio: "node-audio",
  playlist: "timeline",
};

/** Highlights the matched parts of a result title or prompt snippet. */
function MatchText({ text, query }: { text: string; query: string }) {
  let offset = 0;
  return splitNodeSearchMatch(text, query).map((segment) => {
    const key = offset;
    offset += segment.text.length;
    if (segment.match) return <mark key={key}>{segment.text}</mark>;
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
      <p className="nf-node-search-empty" role="status">
        {t("nodeSearch.empty")}
      </p>
    );
  }
  return (
    <div
      className="nf-node-search-options"
      id={listId}
      role="listbox"
      aria-label={t("nodeSearch.title")}
    >
      {results.map((result, index) => {
        const type = result.node.type;
        const title = result.node.title.trim() || t("nodeSearch.untitled");
        const thumbnail = getNodeFlowSearchThumbnail(result.node);
        return (
          <button
            key={result.node.id}
            id={`${listId}-option-${index}`}
            type="button"
            role="option"
            className="nf-node-search-row"
            aria-selected={index === active}
            tabIndex={-1}
            title={t("nodeSearch.locate")}
            onMouseDown={(event) => event.preventDefault()}
            onPointerMove={() => onHover(index)}
            onClick={() => onLocate(result)}
          >
            <span className="nf-node-search-thumb" data-type={type} aria-hidden="true">
              <FlowIcon name={TYPE_ICONS[type]} className="nf-node-search-thumb-fallback" />
              {thumbnail?.kind === "image" ? (
                <CdnImage
                  key={thumbnail.url}
                  src={thumbnail.url}
                  alt=""
                  className="nf-node-search-thumb-media"
                  onLoad={(event) => {
                    event.currentTarget.hidden = false;
                  }}
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                  }}
                />
              ) : thumbnail?.kind === "video" ? (
                <video
                  key={thumbnail.url}
                  src={nodeFlowVideoThumbnailUrl(thumbnail.url)}
                  className="nf-node-search-thumb-media"
                  muted
                  playsInline
                  preload="metadata"
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                  }}
                >
                  <track kind="captions" />
                </video>
              ) : null}
            </span>
            <span className="nf-node-search-copy">
              <span className="nf-node-search-row-title">
                <MatchText text={title} query={query} />
              </span>
              {result.promptSnippet ? (
                <span className="nf-node-search-row-prompt">
                  <span className="nf-node-search-row-label">{t("nodeSearch.promptLabel")}</span>
                  <MatchText text={result.promptSnippet} query={query} />
                </span>
              ) : null}
            </span>
            <span className="nf-node-search-row-type">
              {t(getNodeFlowSearchTypeLabelKey(type))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
