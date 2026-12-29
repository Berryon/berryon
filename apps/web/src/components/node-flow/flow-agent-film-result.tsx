import {
  ArrowCounterClockwiseIcon,
  CheckCircleIcon,
  ClosedCaptioningIcon,
  FilmStripIcon,
  MicrophoneIcon,
  MusicNotesIcon,
  PencilSimpleIcon,
  type Icon as PhosphorIcon,
  PlayIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import { type FlowAgentRunReport, flowNodeToken, type NodeFlowDocument } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { getApiKeyNeed } from "@/lib/api-keys";
import { useBillingEnabled } from "@/lib/billing-display";
import { type FilmAudioItem, filmAudioItems, sumFilmAudio } from "@/lib/flow-agent-film-audio";
import {
  type FilmChange,
  filmSuggestions,
  formatFilmCost,
  summarizeFilm,
} from "@/lib/flow-agent-film-summary";
import { flowAgentItem } from "@/lib/flow-agent-steps";
import { getNodeFlowErrorKey } from "@/lib/generation-preparation-error";
import { nodeFlowVoiceLabel } from "@/lib/node-flow-voices";
import type { FilmRecord, FlowAgentFilmController } from "@/pages/node-flow/use-flow-agent-film";
import {
  FlowAgentBalanceCard,
  FlowAgentCard,
  FlowAgentCardButton,
  FlowAgentNote,
  FlowAgentThumbnail,
} from "./flow-agent-steps-card";
import type { FilmEditRecord } from "./use-flow-agent-chat";

const MAX_CHANGE_ROWS = 3;

const nodeKey = (report: FlowAgentRunReport) =>
  report.nodes
    .map(({ nodeId }) => nodeId)
    .sort()
    .join("\n");

export function matchFilmRecords(
  reports: readonly { id: string; report: FlowAgentRunReport }[],
  records: readonly FilmRecord[],
  document: NodeFlowDocument,
  renewed: (nodeId: string) => boolean = () => false,
): Map<string, FilmRecord> {
  const matched = new Map<string, FilmRecord>();
  const open = new Set(records.filter((record) => !record.editor));
  for (const { id } of reports) {
    const record = records.find((item) => item.id === id);
    if (record && open.delete(record)) matched.set(id, record);
  }
  const audio = new Set(document.nodes.filter(({ type }) => type === "audio").map(({ id }) => id));
  let newest = true;
  for (const { id, report } of [...reports].reverse()) {
    if (matched.has(id)) {
      newest = false;
      continue;
    }
    const record = [...open].findLast((item) => nodeKey(item.report) === nodeKey(report));
    if (!record && !report.nodes.every(({ nodeId }) => audio.has(nodeId))) continue;
    if (record) {
      open.delete(record);
      matched.set(id, record);
    } else if (newest) matched.set(id, reportRecord(id, report, document, renewed));
    newest = false;
  }
  return matched;
}

function reportRecord(
  id: string,
  report: FlowAgentRunReport,
  document: NodeFlowDocument,
  renewed: (nodeId: string) => boolean,
): FilmRecord {
  const results = new Map(report.nodes.map((node) => [node.nodeId, node]));
  return {
    id,
    key: id,
    report,
    items: filmAudioItems(document, [...results.keys()], false).map((item) => {
      const result = results.get(item.nodeId);
      const done = result?.result === "succeeded" || renewed(item.nodeId);
      return { ...item, state: done ? "done" : "failed" };
    }),
    summary: summarizeFilm(document),
    cost: null,
    quiet: true,
    undone: false,
  };
}

export function FlowAgentFilmResult({
  record,
  film,
  document,
  latest,
  disabled,
  onPlay,
  onSuggest,
  onAsk,
}: {
  record: FilmRecord;
  film: FlowAgentFilmController;
  document: NodeFlowDocument;
  latest: boolean;
  disabled: boolean;
  onPlay?: () => void;
  onSuggest: (prompt: string) => void;
  onAsk: (prompt: string) => void;
}) {
  const { t, i18n } = useTranslation("nodeFlow");
  const { summary } = record;
  if (record.undone || film.job?.id === record.id) return null;
  const failed = record.accepted ? [] : film.failedItems(record);
  const detached = record.items.filter(({ state }) => state === "detached");
  const unplaced =
    detached.length > 0 ? (
      <FilmNotice
        text={t(
          detached.every(({ kind }) => kind === "music")
            ? "flowAgent.film.result.musicUnplaced"
            : "flowAgent.film.result.unplaced",
          { title: detached.find(({ kind }) => kind === "voice")?.title ?? "" },
        )}
        action={t("flowAgent.film.result.place")}
        disabled={disabled}
        onAction={() => void film.putInFilm(record.id)}
      />
    ) : null;
  const unsaved = record.unsaved ? (
    <FilmNotice
      text={t("flowAgent.film.result.unsaved")}
      action={t("flowAgent.film.result.saveAgain")}
      disabled={disabled}
      onAction={() => void film.saveAgain()}
    />
  ) : null;
  if (failed.length > 0 || unplaced)
    return (
      <div className="space-y-2.5">
        {failed.length > 0 ? (
          <FilmFailure
            record={record}
            failed={failed}
            film={film}
            document={document}
            disabled={disabled}
          />
        ) : null}
        {unplaced}
        {unsaved}
      </div>
    );
  const seconds = summary.seconds.toFixed(1);
  const trimmed = summary.sourceSeconds - summary.seconds >= 0.05;
  const cost = film.billingEnabled && record.cost ? formatFilmCost(record.cost) : "";
  const undoable = !disabled && film.canUndo(record);
  const tooLong = summary.overrun.filter(({ wholeClip }) => wholeClip);
  const names = new Intl.ListFormat(i18n.resolvedLanguage, { type: "conjunction" });
  const quoted = i18n.resolvedLanguage?.startsWith("zh")
    ? (title: string) => `「${title}」`
    : (title: string) => `“${title}”`;
  return (
    <div className="space-y-2.5">
      <FlowAgentCard
        label={t("flowAgent.film.result.title", { seconds })}
        title={t("flowAgent.film.result.title", { seconds })}
        action={
          cost ? (
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {t("flowAgent.film.result.total", { cost })}
            </span>
          ) : null
        }
        footer={
          undoable || onPlay ? (
            <div className="flex min-h-8 items-center justify-between gap-2">
              {undoable ? (
                <span className="-ml-2">
                  <FlowAgentCardButton onClick={() => film.undo(record)}>
                    <ArrowCounterClockwiseIcon className="size-4" />
                    {t("flowAgent.undo")}
                  </FlowAgentCardButton>
                </span>
              ) : (
                <span />
              )}
              {onPlay ? (
                <FlowAgentCardButton filled disabled={disabled} onClick={onPlay}>
                  <PlayIcon weight="fill" className="size-3" />
                  {t("flowAgent.film.result.play")}
                </FlowAgentCardButton>
              ) : null}
            </div>
          ) : null
        }
      >
        <ul className="space-y-2">
          <ResultRow
            icon={FilmStripIcon}
            label={t(trimmed ? "flowAgent.film.result.trimmed" : "flowAgent.film.result.clips", {
              count: summary.clips,
            })}
            value={trimmed ? `${summary.sourceSeconds.toFixed(1)} → ${seconds}s` : `${seconds}s`}
          />
          {summary.lines > 0 ? (
            <ResultRow
              icon={MicrophoneIcon}
              label={
                summary.voiceId
                  ? nodeFlowVoiceLabel(t, summary.voiceId)
                  : t("flowAgent.film.steps.voice")
              }
              value={t("flowAgent.film.result.lines", { count: summary.lines })}
            />
          ) : null}
          {summary.hasMusic ? (
            <ResultRow
              icon={MusicNotesIcon}
              label={summary.music || t("flowAgent.film.result.music")}
              value={
                summary.ducked && summary.lines > 0
                  ? t("flowAgent.film.result.ducked")
                  : t("flowAgent.film.result.volume", {
                      percent: Math.round(summary.musicVolume * 100),
                    })
              }
            />
          ) : null}
          {summary.captions !== null ? (
            <ResultRow
              icon={ClosedCaptioningIcon}
              label={t("flowAgent.film.result.captions")}
              value={t(summary.captions ? "flowAgent.film.result.on" : "flowAgent.film.result.off")}
            />
          ) : null}
        </ul>
        {summary.overrun.length > 0 ? (
          <div className="mt-2.5">
            <FlowAgentNote alert>
              {t("flowAgent.film.result.overrun", {
                titles: names.format(summary.overrun.map(({ title }) => quoted(title))),
              })}
            </FlowAgentNote>
          </div>
        ) : null}
      </FlowAgentCard>
      {unsaved}
      {latest && !disabled && tooLong.length > 0 ? (
        <div className="space-y-2">
          {(["shorten", "extend"] as const).map((choice) => {
            const ChoiceIcon = choice === "shorten" ? PencilSimpleIcon : VideoCameraIcon;
            return (
              <button
                key={choice}
                type="button"
                onClick={() =>
                  onAsk(
                    t(`flowAgent.film.overrun.${choice}.message`, {
                      shots: names.format(
                        tooLong.map(({ nodeId, title }) => flowNodeToken(nodeId, title)),
                      ),
                    }),
                  )
                }
                className="flex w-full items-center gap-3 rounded-[14px] border border-border/70 bg-muted/[0.28] px-3 py-2.5 text-left transition-colors hover:bg-accent/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChoiceIcon className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-[13px] leading-5 text-foreground">
                    {t(`flowAgent.film.overrun.${choice}.title`)}
                    {choice === "shorten" ? (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {t("flowAgent.film.overrun.recommended")}
                      </span>
                    ) : null}
                  </span>
                  <span className="block text-xs leading-5 text-muted-foreground">
                    {t(`flowAgent.film.overrun.${choice}.hint`)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
      {latest && !disabled ? (
        <div className="flex flex-wrap gap-1.5">
          {filmSuggestions(summary).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onSuggest(t(`flowAgent.film.suggestions.${key}`))}
              className="inline-flex h-7 items-center rounded-full border border-border/60 px-3 text-xs text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t(`flowAgent.film.suggestions.${key}`)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function FilmNotice({
  text,
  action,
  disabled,
  onAction,
}: {
  text: string;
  action: string;
  disabled: boolean;
  onAction: () => void;
}) {
  return (
    <section
      role="alert"
      className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border/70 bg-muted/[0.28] p-3"
    >
      <span className="min-w-0 flex-1 basis-40 text-[13px] leading-5 text-foreground">{text}</span>
      <FlowAgentCardButton filled disabled={disabled} onClick={onAction}>
        {action}
      </FlowAgentCardButton>
    </section>
  );
}

function ResultRow({
  icon: RowIcon,
  label,
  value,
}: {
  icon: PhosphorIcon;
  label: string;
  value: string;
}) {
  return (
    <li className="flex items-center gap-2.5 text-[13px] leading-5">
      <RowIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate" title={label}>
        {label}
      </span>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{value}</span>
    </li>
  );
}

function FilmFailure({
  record,
  failed,
  film,
  document,
  disabled,
}: {
  record: FilmRecord;
  failed: FilmAudioItem[];
  film: FlowAgentFilmController;
  document: NodeFlowDocument;
  disabled: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const amount = film.billingEnabled ? sumFilmAudio(failed) : null;
  const lines = failed.filter(({ kind }) => kind === "voice");
  const captioned = record.summary.captions === true;
  let text = "";
  if (lines.length === 0) text = t("flowAgent.film.result.musicFailed");
  else if (lines.length < failed.length) text = t("flowAgent.film.result.bothFailed");
  else if (lines.length === 1)
    text = t(
      captioned ? "flowAgent.film.result.lineFailed" : "flowAgent.film.result.lineFailedPlain",
      { title: lines[0].title },
    );
  else
    text = t(
      captioned ? "flowAgent.film.result.linesFailed" : "flowAgent.film.result.linesFailedPlain",
      { count: lines.length },
    );
  const retryable = film.records.some(({ id }) => id === record.id);
  const short =
    retryable &&
    amount !== null &&
    film.availableMicroUsd !== undefined &&
    amount > film.availableMicroUsd;
  const reasons = [
    ...new Set(
      failed.flatMap(({ code }) =>
        code && code !== "INSUFFICIENT_BALANCE" && !getApiKeyNeed(code)
          ? [t(getNodeFlowErrorKey(code))]
          : [],
      ),
    ),
  ];
  const uncharged = film.billingEnabled && failed.every((item) => item.uncharged);
  return (
    <div className="space-y-2.5">
      <p className="px-1 text-sm leading-6 text-foreground">{text}</p>
      {short ? (
        <FlowAgentBalanceCard
          remaining={amount}
          available={film.availableMicroUsd}
          done={record.items.filter(({ state }) => state === "done").length}
          total={record.items.length}
          onRecharge={() => void film.retry(record.id)}
          onCancel={() => film.acceptFailure(record.id)}
          disabled={disabled}
        />
      ) : (
        <section
          aria-label={t("flowAgent.run.failedTitle")}
          className="w-full rounded-[14px] border border-destructive/25 bg-destructive/6 p-3"
        >
          <ul className="max-h-60 space-y-2.5 overflow-y-auto">
            {failed.map((item) => (
              <li key={item.nodeId} className="flex items-center gap-2.5">
                {item.clipId ? (
                  <span className="w-[34px] shrink-0">
                    <FlowAgentThumbnail
                      item={flowAgentItem(document, item.clipId, "done")}
                      portrait
                    />
                  </span>
                ) : (
                  <span className="grid size-[34px] shrink-0 place-items-center rounded-[8px] bg-foreground/[0.07]">
                    <MusicNotesIcon className="size-4 text-muted-foreground" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs leading-4 text-muted-foreground">
                    {item.title}
                  </span>
                  <span className="line-clamp-2 text-[13px] leading-5 text-foreground wrap-anywhere">
                    {item.text}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {reasons.length > 0 ? (
            <div className="mt-2">
              <FlowAgentNote>{reasons.join(" ")}</FlowAgentNote>
            </div>
          ) : null}
          <div className="mt-2.5 flex min-h-8 items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {uncharged ? t("flowAgent.run.uncharged") : null}
            </span>
            {retryable && !disabled && !film.busy ? (
              <FlowAgentCardButton primary onClick={() => void film.retry(record.id)}>
                {t("flowAgent.film.result.retry", {
                  cost: amount === null ? "" : formatFilmCost(amount),
                }).trim()}
              </FlowAgentCardButton>
            ) : null}
          </div>
        </section>
      )}
    </div>
  );
}

function changeValue(value: FilmChange["from"], change: FilmChange) {
  if (value === undefined) return "";
  if (typeof value !== "number") return `${value.start.toFixed(1)}–${value.end.toFixed(1)}s`;
  return change.kind === "trim" ? `${value.toFixed(1)}s` : `${Math.round(value * 100)}%`;
}

export function FlowAgentFilmChanges({
  edit,
  onUndo,
}: {
  edit: FilmEditRecord;
  onUndo?: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const billingEnabled = useBillingEnabled();
  const { changes, titles, from, to } = edit;
  if (changes.length === 0) return null;
  const rows =
    changes.length > MAX_CHANGE_ROWS
      ? [
          {
            key: "all",
            label: t("flowAgent.film.change.many", { count: changes.length }),
            from: Math.abs(from - to) >= 0.05 && from > 0 ? `${from.toFixed(1)}s` : "",
            to: Math.abs(from - to) >= 0.05 && from > 0 ? `${to.toFixed(1)}s` : "",
          },
        ]
      : changes.map((change) => ({
          key: `${change.kind}:${change.nodeId ?? ""}`,
          label: t(`flowAgent.film.change.${change.kind}`, {
            title: titles[change.nodeId ?? ""] ?? "",
          }),
          from: changeValue(change.from, change),
          to: changeValue(change.to, change),
        }));
  return (
    <ul className="w-full space-y-1 rounded-[14px] border border-border/70 bg-muted/[0.28] py-2 pr-2 pl-3">
      {rows.map((row, index) => (
        <li key={row.key} className="flex min-h-7 items-center gap-2.5 text-[13px] leading-5">
          <CheckCircleIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="truncate">{row.label}</span>
            {row.from ? (
              <span className="shrink-0 tabular-nums">
                <span className="text-muted-foreground">{row.from} → </span>
                {row.to}
              </span>
            ) : null}
          </span>
          {index === 0 && billingEnabled ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              {t("flowAgent.film.change.free")}
            </span>
          ) : null}
          {index === 0 && onUndo ? (
            <button
              type="button"
              onClick={onUndo}
              aria-label={t("flowAgent.undo")}
              title={t("flowAgent.undo")}
              className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowCounterClockwiseIcon className="size-4" />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
