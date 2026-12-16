import { getVideoModelConfig, type NodeFlowDocument, type VideoModel } from "@repo/shared";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CdnImage } from "@/components/common/cdn-image";
import { buildNodeFlowStoryboard, type NodeFlowStoryboardShot } from "@/lib/node-flow-storyboard";
import {
  buildNodeFlowFilmTemplate,
  buildNodeFlowStoryboardCsv,
  buildNodeFlowTimeline,
  type NodeFlowShotSize,
  type NodeFlowTimelineShotPlan,
} from "@/lib/node-flow-timeline";
import { nodeFlowVideoThumbnailUrl } from "@/lib/node-flow-video-thumbnail";
import { FlowIcon } from "./flow-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./storyboard.css";

const VIDEO_MODES = ["text", "first-frame", "start-end", "reference"] as const;

const SHOT_SIZE_LABEL_KEYS: Record<NodeFlowShotSize, string> = {
  wide: "storyboardEdit.wide",
  medium: "storyboardEdit.medium",
  "close-up": "storyboardEdit.closeUp",
  "extreme-close-up": "storyboardEdit.extremeCloseUp",
  detail: "storyboardEdit.detail",
  other: "storyboardEdit.other",
};

export interface NodeFlowStoryboardProps {
  document: NodeFlowDocument;
  /** Selects and centers the shot's node; the drawer stays open. */
  onSelect: (nodeId: string) => void;
  /** Optional sink (tests/embedding) replacing the clipboard write. */
  onCopy?: (markdown: string) => void;
  /** Whether the film drawer shows this tab. */
  open?: boolean;
}

function shotModelLabel(model: string | null): string | null {
  if (!model) return null;
  return getVideoModelConfig(model as VideoModel)?.name ?? model;
}

function formatSeconds(value: number): string {
  return Number.isFinite(value) ? Math.max(0, value).toFixed(1) : "0.0";
}

/** Markdown table cell: escape pipes and fold newlines so one shot stays one row. */
function markdownCell(value: string): string {
  // Escape backslashes before pipes so a literal "\|" cannot break the table cell.
  return value.replaceAll("\\", "\\\\").replaceAll("|", "\\|").replaceAll(/\r?\n/g, " ").trim();
}

/** Browser-native download for a generated object URL (kept alive by the caller's state). */
function triggerAnchorDownload(url: string, fileName: string) {
  if (!url || typeof document === "undefined") return;
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/**
 * B1 storyboard: the shot list as a read-only table inside the film drawer, with Markdown copy,
 * CSV and film-template export. Order, trims and narration are edited in the timeline tab and
 * voiceovers in the voiceover tab; rows here only locate their node on the canvas.
 *
 * Rows come from `buildNodeFlowTimeline` (explicit order/trims/narration/dialogue/shot size)
 * merged with the per-node display projection (`buildNodeFlowStoryboard`).
 */
export function NodeFlowStoryboard({
  document,
  onSelect,
  onCopy,
  open = true,
}: NodeFlowStoryboardProps) {
  const { t } = useTranslation("nodeFlow");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const timeline = useMemo(() => buildNodeFlowTimeline(document), [document]);
  const storyboard = useMemo(() => buildNodeFlowStoryboard(document), [document]);
  const detailByNode = useMemo(
    () => new Map(storyboard.shots.map((shot) => [shot.nodeId, shot])),
    [storyboard],
  );
  const rows = useMemo(
    () => timeline.shots.map((shot) => ({ shot, detail: detailByNode.get(shot.nodeId) })),
    [timeline, detailByNode],
  );
  useEffect(
    () => () => {
      if (downloadUrl && typeof URL.revokeObjectURL === "function")
        URL.revokeObjectURL(downloadUrl);
    },
    [downloadUrl],
  );

  const statusLabel = (status: NodeFlowTimelineShotPlan["status"]) =>
    status === "idle" ? t("storyboard.statusIdle") : t(`status.${status}`);

  const modeLabel = (mode: string) =>
    (VIDEO_MODES as readonly string[]).includes(mode) ? t(`video.modes.${mode}`) : mode;

  const paramParts = (detail: NodeFlowStoryboardShot | undefined): string[] => {
    if (!detail) return [];
    const parts: string[] = [];
    const model = shotModelLabel(detail.model);
    if (model) parts.push(model);
    if (detail.mode) parts.push(modeLabel(detail.mode));
    if (detail.resolution) parts.push(detail.resolution);
    if (detail.audio !== null)
      parts.push(detail.audio ? t("storyboard.audioOn") : t("storyboard.audioOff"));
    if (detail.aspectRatio) parts.push(detail.aspectRatio);
    return parts;
  };

  const buildMarkdown = () => {
    const lines = rows.map(({ shot, detail }, index) => {
      const params = paramParts(detail).join(" · ") || "—";
      return `| ${index + 1} | ${markdownCell(shot.title || t("media.video"))} | ${markdownCell(
        statusLabel(shot.status),
      )} | ${formatSeconds(shot.duration)}s | ${markdownCell(params)} | ${markdownCell(
        detail?.prompt ?? "",
      )} |`;
    });
    return [
      `# ${t("storyboard.title")}`,
      "",
      t("storyboard.markdownHeader"),
      "| --- | --- | --- | --- | --- | --- |",
      ...lines,
    ].join("\n");
  };

  const copy = async () => {
    const markdown = buildMarkdown();
    try {
      if (onCopy) onCopy(markdown);
      else await navigator.clipboard.writeText(markdown);
      toast.success(t("storyboard.copied"));
    } catch {
      toast.error(t("storyboard.copyFailed"));
    }
  };

  const downloadContent = (content: string, mimeType: string, fileName: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : "";
    setDownloadUrl(url);
    triggerAnchorDownload(url, fileName);
  };

  const exportCsv = () =>
    downloadContent(
      buildNodeFlowStoryboardCsv(timeline),
      "text/csv;charset=utf-8",
      `berryon-storyboard-${formatSeconds(timeline.totalSeconds)}s.csv`,
    );

  const exportTemplate = () =>
    downloadContent(
      JSON.stringify(buildNodeFlowFilmTemplate(timeline), null, 2),
      "application/json",
      "berryon-film-template.json",
    );

  if (!open) return null;
  const empty = rows.length === 0;
  return (
    <div
      ref={nodeFlowWheelGuard}
      className="nf-storyboard nodrag nopan nowheel"
      data-storyboard-panel="true"
    >
      <div className="nf-storyboard-toolbar">
        <p className="nf-storyboard-readonly" data-storyboard-readonly="true">
          {t("storyboardEdit.readOnlyHint")}
        </p>
        <button
          type="button"
          className="nf-storyboard-action"
          data-storyboard-csv-export="true"
          disabled={empty}
          onClick={exportCsv}
        >
          <FlowIcon name="preview-download" />
          {t("storyboardEdit.csvExport")}
        </button>
        <button
          type="button"
          className="nf-storyboard-action"
          data-storyboard-template-export="true"
          disabled={empty}
          onClick={exportTemplate}
        >
          <FlowIcon name="results-download" />
          {t("storyboardEdit.templateExport")}
        </button>
        <button
          type="button"
          className="nf-storyboard-action"
          data-storyboard-copy="true"
          disabled={empty}
          onClick={() => void copy()}
        >
          <FlowIcon name="results-copy" />
          {t("storyboard.copy")}
        </button>
      </div>
      {empty ? (
        <p className="nf-storyboard-empty">{t("storyboard.empty")}</p>
      ) : (
        <div className="nf-storyboard-scroll">
          <table className="nf-storyboard-table">
            <caption className="sr-only">{t("storyboard.title")}</caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t("storyboard.columnShot")}</th>
                <th scope="col">{t("storyboardEdit.shotSizeLabel")}</th>
                <th scope="col">{t("storyboardEdit.dialogueLabel")}</th>
                <th scope="col">{t("storyboardEdit.narrationLabel")}</th>
                <th scope="col">{t("storyboard.columnDuration")}</th>
                <th scope="col">{t("storyboard.columnStatus")}</th>
                <th scope="col">{t("storyboard.columnParams")}</th>
                <th scope="col">{t("storyboard.columnPrompt")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ shot, detail }, index) => (
                <tr
                  key={shot.nodeId}
                  data-storyboard-shot-index={index + 1}
                  onClick={() => onSelect(shot.nodeId)}
                >
                  <td className="nf-storyboard-index">
                    <span className="nf-storyboard-thumb">
                      {detail?.mediaUrl && detail.mediaType === "image" ? (
                        <CdnImage
                          className="nf-storyboard-thumb-media"
                          src={detail.mediaUrl}
                          alt=""
                        />
                      ) : detail?.mediaUrl ? (
                        <video
                          className="nf-storyboard-thumb-media"
                          src={nodeFlowVideoThumbnailUrl(detail.mediaUrl)}
                          muted
                          preload="metadata"
                          playsInline
                          tabIndex={-1}
                        />
                      ) : null}
                    </span>
                    {index + 1}
                  </td>
                  <td>
                    {/* The row click is a pointer shortcut; this button is the keyboard path. */}
                    <button
                      type="button"
                      className="nf-storyboard-locate"
                      data-storyboard-locate="true"
                      title={t("film.locateShot", { index: index + 1 })}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(shot.nodeId);
                      }}
                    >
                      {shot.title || t("media.video")}
                    </button>
                  </td>
                  <td>{shot.shotSize ? t(SHOT_SIZE_LABEL_KEYS[shot.shotSize]) : "—"}</td>
                  <td title={shot.dialogue || undefined}>{shot.dialogue || "—"}</td>
                  <td title={shot.narration || undefined}>{shot.narration || "—"}</td>
                  <td className="nf-storyboard-number">{formatSeconds(shot.duration)}s</td>
                  <td>
                    <span
                      className="nf-storyboard-status"
                      data-status={shot.status}
                      title={detail?.error ?? undefined}
                    >
                      {statusLabel(shot.status)}
                    </span>
                  </td>
                  <td>{paramParts(detail).join(" · ") || "—"}</td>
                  <td title={detail?.prompt || undefined}>{detail?.prompt || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
