import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { getNodeFlowPlaylistClips, getNodeFlowPlaylistSummary } from "@/lib/node-flow-playlist";
import { FlowIcon } from "./flow-icons";
import "./playlist.css";

export interface NodeFlowPlaylistNodeCardProps {
  document: NodeFlowDocument;
  node: NodeFlowNode;
  expanded?: boolean;
  /** Opens the playlist editor for this node. */
  onOpen: (playlistId: string) => void;
}

function formatSeconds(value: number): string {
  return Number.isFinite(value) ? Math.max(0, value).toFixed(1) : "0.0";
}

/**
 * P0 playlist node card: title, clip count, total duration and up to three clip
 * thumbnails. The canvas owns node rendering/selection; the card only exposes the open action.
 */
export function NodeFlowPlaylistNodeCard({
  document,
  node,
  expanded = false,
  onOpen,
}: NodeFlowPlaylistNodeCardProps) {
  const { t } = useTranslation("nodeFlow");
  const clips = useMemo(() => getNodeFlowPlaylistClips(document, node.id), [document, node.id]);
  const summary = useMemo(() => getNodeFlowPlaylistSummary(document, node.id), [document, node.id]);
  return (
    <section className="nf-playlist-node" data-playlist-node="true">
      <header className="nf-playlist-node-header">
        <span className="nf-playlist-node-title">{node.title || t("film.title")}</span>
        <button
          type="button"
          className="nf-playlist-node-open"
          data-playlist-open={node.id}
          aria-expanded={expanded}
          aria-label={t("film.openEditor")}
          title={t("film.openEditor")}
          onClick={(event) => {
            event.stopPropagation();
            onOpen(node.id);
          }}
        >
          <FlowIcon name="playlist" />
        </button>
      </header>
      <div className="nf-playlist-node-meta">
        <span data-playlist-node-count="true">{t("film.shots", { count: summary.clipCount })}</span>
        <span data-playlist-node-total="true">
          {t("playlist.total", { seconds: formatSeconds(summary.totalSeconds) })}
        </span>
      </div>
      {clips.length === 0 ? (
        <p className="nf-playlist-node-empty">{t("film.noShots")}</p>
      ) : (
        <div className="nf-playlist-node-thumbs">
          {clips.slice(0, 3).map((clip) => (
            <span className="nf-playlist-node-thumb" key={`${clip.nodeId}-${clip.index}`}>
              {clip.url ? (
                <video
                  className="nf-playlist-node-thumb-media"
                  src={clip.url}
                  muted
                  preload="metadata"
                  playsInline
                  aria-label={clip.title || t("film.title")}
                />
              ) : (
                <FlowIcon className="nf-playlist-node-thumb-placeholder" name="node-video" />
              )}
            </span>
          ))}
        </div>
      )}
      {summary.missingClipCount > 0 && (
        <p className="nf-playlist-node-missing" data-playlist-node-missing="true">
          {t("playlist.invalidClip")}
        </p>
      )}
    </section>
  );
}
