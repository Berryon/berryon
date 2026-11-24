import {
  getVideoModelConfig,
  NODE_FLOW_SHOT_SIZES,
  type NodeFlowDocument,
  type VideoModel,
} from "@repo/shared";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CdnImage } from "@/components/common/cdn-image";
import { buildNodeFlowStoryboard, type NodeFlowStoryboardShot } from "@/lib/node-flow-storyboard";
import {
  applyNodeFlowFilmTemplate,
  applyNodeFlowStoryboardCsv,
  buildNodeFlowFilmTemplate,
  buildNodeFlowStoryboardCsv,
  buildNodeFlowTimeline,
  type NodeFlowShotSize,
  type NodeFlowTimelineShotPlan,
  parseNodeFlowFilmTemplate,
  parseNodeFlowStoryboardCsv,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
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
  /** Selects and centers the shot's node; the panel stays open. */
  onSelect: (nodeId: string) => void;
  /** Optional sink (tests/embedding) replacing the clipboard write. */
  onCopy?: (markdown: string) => void;
  /** Receives edited documents (single commit in the canvas owner); absent = read-only. */
  onChange?: (nextDocument: NodeFlowDocument) => void;
  /**
   * Controlled open state. The canvas owns one right-panel slot so the side panels never stack
   * on top of each other; standalone tests and embeds can leave it uncontrolled.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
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
 * B1 storyboard panel: a floating trigger plus a right-side shot list summary.
 *
 * Rows come from `buildNodeFlowTimeline` (explicit order/trims/narration/dialogue/shot size) merged
 * with the existing per-node display projection (`buildNodeFlowStoryboard`), so editing order matches
 * the timeline and export. Read-only without `onChange`; CSV and film-template import/export are
 * wired through the pure timeline helpers and written back as single document changes.
 */
export function NodeFlowStoryboard({
  document,
  onSelect,
  onCopy,
  onChange,
  open: openProp,
  onOpenChange,
}: NodeFlowStoryboardProps) {
  const { t } = useTranslation("nodeFlow");
  const panelId = useId();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = openProp ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setUncontrolledOpen(next);
  };
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const templateInputRef = useRef<HTMLInputElement>(null);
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
  const editable = Boolean(onChange);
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

  const commitShot = (nodeId: string, patch: Parameters<typeof updateNodeFlowTimelineShot>[2]) => {
    if (!onChange) return;
    onChange(updateNodeFlowTimelineShot(document, nodeId, patch));
  };

  const downloadContent = (content: string, mimeType: string, fileName: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : "";
    setDownloadUrl(url);
    triggerAnchorDownload(url, fileName);
  };

  const exportCsv = () => {
    setError(null);
    setNotice(null);
    downloadContent(
      buildNodeFlowStoryboardCsv(timeline),
      "text/csv;charset=utf-8",
      `berryon-storyboard-${formatSeconds(timeline.totalSeconds)}s.csv`,
    );
  };

  const exportTemplate = () => {
    setError(null);
    setNotice(null);
    downloadContent(
      JSON.stringify(buildNodeFlowFilmTemplate(timeline), null, 2),
      "application/json",
      "berryon-film-template.json",
    );
  };

  const importCsv = async (file: File | undefined) => {
    if (!file || !onChange) return;
    setError(null);
    setNotice(null);
    try {
      const parsed = parseNodeFlowStoryboardCsv(await file.text());
      if (parsed.errors.length > 0) {
        setError(`${t("storyboardEdit.importFailed")} ${parsed.errors[0]}`);
        return;
      }
      onChange(applyNodeFlowStoryboardCsv(document, parsed.rows));
      setNotice(t("storyboardEdit.appliedCsv"));
    } catch {
      setError(t("storyboardEdit.importFailed"));
    }
  };

  const importTemplate = async (file: File | undefined) => {
    if (!file || !onChange) return;
    setError(null);
    setNotice(null);
    try {
      const parsed = parseNodeFlowFilmTemplate(await file.text());
      if (!parsed.template || parsed.errors.length > 0) {
        setError(`${t("storyboardEdit.importFailed")} ${parsed.errors[0] ?? ""}`.trim());
        return;
      }
      if (parsed.template.shots.length !== timeline.shots.length) {
        // Shot-count mismatch is the only rejection mode the lib reports via the same reference.
        setError(t("storyboardEdit.importFailed"));
        return;
      }
      const next = applyNodeFlowFilmTemplate(document, parsed.template);
      if (next === document) {
        // Idempotent re-import: a valid template that changes nothing is still "applied".
        setNotice(t("storyboardEdit.appliedTemplate"));
        return;
      }
      onChange(next);
      setNotice(t("storyboardEdit.appliedTemplate"));
    } catch {
      setError(t("storyboardEdit.importFailed"));
    }
  };

  const shotField = (
    shot: NodeFlowTimelineShotPlan,
    kind: "dialogue" | "narration",
    maxLength: number,
    label: string,
  ) => (
    <StoryboardTextField
      kind={kind}
      label={label}
      maxLength={maxLength}
      disabled={!editable}
      value={shot[kind] ?? ""}
      onChange={(raw) => commitShot(shot.nodeId, { [kind]: raw })}
    />
  );

  return (
    <>
      <button
        type="button"
        className="nf-storyboard-trigger nodrag nopan nowheel"
        data-storyboard-trigger="true"
        aria-label={t("storyboard.open")}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <FlowIcon name="selection-layout" />
        <span>{t("storyboard.title")}</span>
      </button>
      {open && (
        <aside
          id={panelId}
          ref={nodeFlowWheelGuard}
          className="nf-storyboard nodrag nopan nowheel"
          data-storyboard-panel="true"
          aria-label={t("storyboard.title")}
        >
          <header className="nf-storyboard-header">
            <div className="nf-storyboard-heading">
              <span className="nf-storyboard-title">{t("storyboard.title")}</span>
              <span className="nf-storyboard-summary">
                {t("storyboard.summary", {
                  count: timeline.shots.length,
                  total: formatSeconds(timeline.totalSeconds),
                })}
              </span>
            </div>
            <div className="nf-storyboard-actions">
              <button
                type="button"
                className="nf-storyboard-action"
                data-storyboard-csv-export="true"
                aria-label={t("storyboardEdit.csvExport")}
                title={t("storyboardEdit.csvExport")}
                disabled={timeline.shots.length === 0}
                onClick={exportCsv}
              >
                <FlowIcon name="preview-download" />
              </button>
              <button
                type="button"
                className="nf-storyboard-action"
                data-storyboard-csv-import="true"
                aria-label={t("storyboardEdit.csvImport")}
                title={t("storyboardEdit.csvImport")}
                disabled={!editable}
                onClick={() => csvInputRef.current?.click()}
              >
                <FlowIcon name="upload" />
              </button>
              <button
                type="button"
                className="nf-storyboard-action"
                data-storyboard-template-export="true"
                aria-label={t("storyboardEdit.templateExport")}
                title={t("storyboardEdit.templateExport")}
                disabled={timeline.shots.length === 0}
                onClick={exportTemplate}
              >
                <FlowIcon name="results-download" />
              </button>
              <button
                type="button"
                className="nf-storyboard-action"
                data-storyboard-template-import="true"
                aria-label={t("storyboardEdit.templateImport")}
                title={t("storyboardEdit.templateImport")}
                disabled={!editable}
                onClick={() => templateInputRef.current?.click()}
              >
                <FlowIcon name="upload" />
              </button>
              <button
                type="button"
                className="nf-storyboard-action"
                data-storyboard-copy="true"
                aria-label={t("storyboard.copy")}
                title={t("storyboard.copy")}
                onClick={() => void copy()}
              >
                <FlowIcon name="results-copy" />
              </button>
              <button
                type="button"
                className="nf-storyboard-action"
                data-storyboard-close="true"
                aria-label={t("storyboard.close")}
                title={t("storyboard.close")}
                onClick={() => setOpen(false)}
              >
                <FlowIcon name="shortcut-close" />
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                data-storyboard-csv-import-input="true"
                aria-label={t("storyboardEdit.csvImport")}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  void importCsv(file);
                }}
              />
              <input
                ref={templateInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                data-storyboard-template-import-input="true"
                aria-label={t("storyboardEdit.templateImport")}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  void importTemplate(file);
                }}
              />
            </div>
          </header>
          {!editable && (
            <p className="nf-storyboard-readonly" data-storyboard-readonly="true">
              {t("storyboardEdit.readOnlyHint")}
            </p>
          )}
          {error && (
            <p className="nf-storyboard-error" role="alert" data-storyboard-error="true">
              {error}
            </p>
          )}
          {notice && (
            <p className="nf-storyboard-notice" data-storyboard-notice="true">
              {notice}
            </p>
          )}
          {rows.length === 0 ? (
            <p className="nf-storyboard-empty">{t("storyboard.empty")}</p>
          ) : (
            <div className="nf-storyboard-list">
              {rows.map(({ shot, detail }, index) => (
                <div
                  key={shot.nodeId}
                  className="nf-storyboard-shot"
                  data-storyboard-shot-index={index + 1}
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    if (
                      event.target instanceof Element &&
                      event.target.closest(".nf-storyboard-edits")
                    )
                      return;
                    onSelect(shot.nodeId);
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.target instanceof Element &&
                      event.target.closest(".nf-storyboard-edits")
                    )
                      return;
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    onSelect(shot.nodeId);
                  }}
                >
                  <span className="nf-storyboard-shot-number">{index + 1}</span>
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
                        src={detail.mediaUrl}
                        muted
                        preload="metadata"
                        playsInline
                        aria-label={shot.title || t("media.video")}
                      />
                    ) : (
                      <FlowIcon className="nf-storyboard-thumb-placeholder" name="node-video" />
                    )}
                  </span>
                  <span className="nf-storyboard-shot-body">
                    <span className="nf-storyboard-shot-head">
                      <span className="nf-storyboard-shot-title">
                        {shot.title || t("media.video")}
                      </span>
                      <span
                        className="nf-storyboard-status"
                        data-status={shot.status}
                        title={detail?.error ?? undefined}
                      >
                        {statusLabel(shot.status)}
                      </span>
                    </span>
                    <span className="nf-storyboard-shot-params">
                      {paramParts(detail).join(" · ") || "—"}
                    </span>
                    <span className="nf-storyboard-shot-prompt">{detail?.prompt || "—"}</span>
                    <span className="nf-storyboard-edits">
                      <label className="nf-storyboard-field">
                        <span className="nf-storyboard-field-label">
                          {t("storyboardEdit.shotSizeLabel")}
                        </span>
                        <select
                          className="nf-storyboard-select"
                          data-storyboard-shot-size="true"
                          aria-label={t("storyboardEdit.shotSizeLabel")}
                          disabled={!editable}
                          value={shot.shotSize ?? ""}
                          onChange={(event) => {
                            const value = event.target.value;
                            const shotSize =
                              NODE_FLOW_SHOT_SIZES.find((size) => size === value) ?? null;
                            commitShot(shot.nodeId, { shotSize });
                          }}
                        >
                          <option value="">{t("storyboardEdit.shotSizeNone")}</option>
                          {NODE_FLOW_SHOT_SIZES.map((size) => (
                            <option key={size} value={size}>
                              {t(SHOT_SIZE_LABEL_KEYS[size])}
                            </option>
                          ))}
                        </select>
                      </label>
                      {shotField(shot, "dialogue", 500, t("storyboardEdit.dialogueLabel"))}
                      {shotField(shot, "narration", 300, t("storyboardEdit.narrationLabel"))}
                    </span>
                  </span>
                  <span className="nf-storyboard-shot-duration">
                    {formatSeconds(shot.duration)}s
                  </span>
                </div>
              ))}
            </div>
          )}
        </aside>
      )}
    </>
  );
}

/** Editable single-line field with a local draft so typing is not clobbered by a commit. */
function StoryboardTextField({
  kind,
  label,
  value,
  maxLength,
  disabled,
  onChange,
}: {
  kind: "dialogue" | "narration";
  label: string;
  value: string;
  maxLength: number;
  disabled: boolean;
  onChange: (raw: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);
  return (
    <label className="nf-storyboard-field">
      <span className="nf-storyboard-field-label">{label}</span>
      <input
        type="text"
        className="nf-storyboard-input"
        value={draft}
        maxLength={maxLength}
        disabled={disabled}
        aria-label={label}
        data-storyboard-dialogue={kind === "dialogue" ? "true" : undefined}
        data-storyboard-narration={kind === "narration" ? "true" : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setDraft(value);
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          if (event.target.value.length <= maxLength) onChange(event.target.value);
        }}
      />
    </label>
  );
}
