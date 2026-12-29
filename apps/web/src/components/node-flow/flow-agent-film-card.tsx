import {
  ClosedCaptioningIcon,
  FilmStripIcon,
  MicrophoneIcon,
  MusicNotesIcon,
  PencilSimpleIcon,
  type Icon as PhosphorIcon,
  PlayIcon,
  StopIcon,
  XIcon,
} from "@phosphor-icons/react";
import { type NodeFlowDocument, type NodeFlowVoice, ttsVoiceIdsForModel } from "@repo/shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Shimmer } from "@/components/ui/shimmer";
import { Switch } from "@/components/ui/switch";
import type { FilmAudioItem, FilmValues } from "@/lib/flow-agent-film-audio";
import {
  estimateFilmSeconds,
  estimateSpeechSeconds,
  formatFilmCost,
  summarizeFilm,
} from "@/lib/flow-agent-film-summary";
import { flowAgentItem } from "@/lib/flow-agent-steps";
import { isComposingKey } from "@/lib/ime-keyboard";
import { nodeFlowVoiceLabel, nodeFlowVoiceSample } from "@/lib/node-flow-voices";
import { cn } from "@/lib/utils";
import type { FlowAgentFilmController } from "@/pages/node-flow/use-flow-agent-film";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import {
  FlowAgentBalanceCard,
  FlowAgentCard,
  FlowAgentCardButton,
  FlowAgentNote,
  FlowAgentThumbnail,
  useShortfallLabel,
} from "./flow-agent-steps-card";
import { nodeFlowWheelGuard } from "./wheel-guard";

const MUSIC = "music";
const MAX_LINE = 300;
const MAX_MUSIC = 1_000;
const iconButton =
  "grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

export function FlowAgentFilmCard({
  film,
  document,
  disabled,
  ready,
}: {
  film: FlowAgentFilmController;
  document: NodeFlowDocument;
  disabled: boolean;
  ready: boolean;
}) {
  if (film.job || film.activeRun) return <FilmProgress film={film} />;
  if (!film.proposal || !ready) return null;
  return (
    <FilmApproval
      key={film.proposal.id}
      film={film}
      proposal={film.proposal}
      document={document}
      disabled={disabled}
    />
  );
}

function InlineText({
  value,
  label,
  maxLength,
  onChange,
  onDone,
}: {
  value: string;
  label: string;
  maxLength: number;
  onChange: (value: string) => void;
  onDone: (value: string | null, reason: "keyboard" | "blur") => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  const fit = () => {
    const field = input.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  };
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = `${field.scrollHeight}px`;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);
  const finish = (save: boolean, reason: "keyboard" | "blur") => {
    if (finished.current) return;
    finished.current = true;
    const text = input.current?.value.replace(/\s*\n\s*/g, " ").trim() ?? value;
    onDone(save ? text : null, reason);
  };
  return (
    <textarea
      ref={input}
      rows={1}
      aria-label={label}
      maxLength={maxLength}
      defaultValue={value}
      className="block w-full resize-none overflow-hidden bg-transparent p-0 text-[13px] leading-5 text-foreground caret-primary outline-hidden select-text"
      onChange={(event) => {
        fit();
        onChange(event.target.value);
      }}
      onBlur={() => finish(true, "blur")}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (isComposingKey(event.nativeEvent)) return;
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        if (!event.repeat) finish(event.key === "Enter", "keyboard");
      }}
    />
  );
}

function withText(values: FilmValues, target: string, text: string): FilmValues {
  if (target === MUSIC) {
    const { music, ...rest } = values;
    return music && text ? { ...rest, music: { ...music, description: text } } : rest;
  }
  return {
    ...values,
    lines: values.lines.flatMap((line) => {
      if (line.nodeId !== target) return [line];
      return text ? [{ ...line, text }] : [];
    }),
  };
}

function SettingRow({
  icon: RowIcon,
  className,
  children,
}: {
  icon: PhosphorIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative flex min-h-10 items-center gap-2.5 rounded-[10px] bg-background/40 pr-1.5 pl-3 text-[13px] leading-5",
        className,
      )}
    >
      <RowIcon className="size-4 shrink-0 text-muted-foreground" />
      {children}
    </div>
  );
}

function VoiceSample({ src }: { src: string }) {
  const { t } = useTranslation("nodeFlow");
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    if (playing) audio.current?.pause();
    else void audio.current?.play().catch(() => setPlaying(false));
  };
  const SampleIcon = playing ? StopIcon : PlayIcon;
  return (
    <>
      <button
        type="button"
        onClick={toggle}
        className="absolute right-9 inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SampleIcon weight="fill" className="size-3" />
        {t(playing ? "flowAgent.film.stopListening" : "flowAgent.film.listen")}
      </button>
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={(event) => {
          event.currentTarget.currentTime = 0;
          setPlaying(false);
        }}
      >
        <track kind="captions" />
      </audio>
    </>
  );
}

function VoiceRow({
  voice,
  disabled,
  onChange,
}: {
  voice: NodeFlowVoice;
  disabled: boolean;
  onChange: (voice: NodeFlowVoice) => void;
}) {
  const { t, i18n } = useTranslation("nodeFlow");
  const sample = nodeFlowVoiceSample(voice, i18n.resolvedLanguage);
  return (
    <SettingRow icon={MicrophoneIcon} className="pr-0">
      <Select
        value={voice.voiceId}
        disabled={disabled}
        onValueChange={(voiceId) => onChange({ ...voice, voiceId })}
      >
        <SelectTrigger
          aria-label={t("flowAgent.film.voice")}
          className="-ml-8 h-10 flex-1 rounded-[10px] border-0 pr-3 pl-8 text-[13px] shadow-none"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          ref={nodeFlowWheelGuard}
          style={{ zIndex: 300 }}
          className="nodrag nopan nowheel max-h-72"
        >
          {ttsVoiceIdsForModel(voice.model).map((id) => (
            <SelectItem key={id} value={id} className="text-xs">
              {nodeFlowVoiceLabel(t, id)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {sample ? <VoiceSample key={sample} src={sample} /> : null}
    </SettingRow>
  );
}

const PROBLEM_NOTES = {
  paused: "flowAgent.film.paused",
  unconfirmed: "groupExecution.unconfirmed",
  changed: "flowAgent.run.recheck",
  failed: "flowAgent.film.startFailed",
  blocked: "flowAgent.film.blocked",
  missing: "flowAgent.film.missing",
  balance: "flowAgent.run.balance",
} as const;

function FilmApproval({
  film,
  proposal,
  document,
  disabled,
}: {
  film: FlowAgentFilmController;
  proposal: NonNullable<FlowAgentFilmController["proposal"]>;
  document: NodeFlowDocument;
  disabled: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const [draft, setDraft] = useState<{ target: string; text: string } | null>(null);
  const focusNext = useRef<string | null>(null);
  const { values } = proposal;
  const { billingEnabled, availableMicroUsd, problem, starting, held, waiting } = film;
  const typed = draft?.text.replace(/\s*\n\s*/g, " ").trim() ?? "";
  const effective = draft ? withText(values, draft.target, typed) : values;
  const { lines, voice, music } = values;
  const speaks = effective.lines.length > 0;
  const empty = !speaks && !effective.music;
  const total = empty ? null : film.quote(effective);
  const fixed = disabled || held || starting;
  const short =
    billingEnabled &&
    total !== null &&
    !held &&
    problem !== "changed" &&
    (problem === "balance" || (availableMicroUsd !== undefined && total > availableMicroUsd));
  const shortfall = useShortfallLabel(total ?? undefined, availableMicroUsd);
  const speed = voice?.speed;
  let title = "flowAgent.film.title";
  if (lines.length === 0) title = "flowAgent.film.titleMusic";
  else if (!music) title = "flowAgent.film.titleVoice";
  let note = problem && !short ? t(PROBLEM_NOTES[problem]) : "";
  if (!note && !empty && billingEnabled && total === null) note = t("flowAgent.run.blocked");
  const cost = billingEnabled && total !== null ? formatFilmCost(total) : "";
  const pressable = !disabled && !empty && (!billingEnabled || total !== null);

  const finishEdit =
    (target: string, initial: string) => (text: string | null, reason: "keyboard" | "blur") => {
      if (reason === "keyboard") focusNext.current = target;
      setDraft(null);
      if (text !== null && text !== initial) film.edit(withText(values, target, text));
    };
  const opener = (target: string) => (element: HTMLButtonElement | null) => {
    if (!element || focusNext.current !== target) return;
    focusNext.current = null;
    element.focus();
  };

  let primary: ReactNode = null;
  if (held && !starting) {
    if (!disabled)
      primary = (
        <FlowAgentCardButton primary onClick={() => void film.approve()}>
          {t("flowAgent.run.retry")}
        </FlowAgentCardButton>
      );
  } else if (starting || waiting)
    primary = (
      <Shimmer role="status" className="text-xs text-muted-foreground">
        {t(starting ? "flowAgent.run.starting" : "flowAgent.run.syncing")}
      </Shimmer>
    );
  else if (short)
    primary = (
      <FlowAgentCardButton primary disabled={disabled} onClick={film.recharge}>
        {t("flowAgent.run.topUp")}
      </FlowAgentCardButton>
    );
  else if (pressable)
    primary = (
      <FlowAgentCardButton primary onClick={() => void film.approve()}>
        {t("flowAgent.run.approve", { cost }).trim()}
      </FlowAgentCardButton>
    );
  const replacesMusic = lines.length === 0 && summarizeFilm(document).hasMusic;
  let hint = "";
  if (!billingEnabled) hint = t("flowAgent.run.providerHint");
  else if (lines.length > 0) hint = t("flowAgent.film.freeText");

  return (
    <FlowAgentCard
      label={t(title)}
      title={t(title)}
      action={
        speaks ? (
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {t("flowAgent.film.about", {
              seconds: Math.round(estimateFilmSeconds(document, effective.lines, speed)),
            })}
          </span>
        ) : null
      }
      footer={
        <>
          {note ? <FlowAgentNote alert>{note}</FlowAgentNote> : null}
          {short ? (
            <p role="status" className="mb-2 flex items-baseline gap-2 text-[13px] leading-5">
              <span className="font-medium">{shortfall}</span>
              <span className="text-xs text-muted-foreground">
                {t("flowAgent.run.startAfterTopUp")}
              </span>
            </p>
          ) : null}
          <div className="flex min-h-8 flex-wrap items-center justify-end gap-1.5">
            {hint ? (
              <span className="mr-auto text-xs leading-5 text-muted-foreground">{hint}</span>
            ) : null}
            {held || starting ? null : (
              <FlowAgentCardButton onClick={film.dismiss}>
                {t(replacesMusic ? "flowAgent.film.keepMusic" : "flowAgent.run.dismiss")}
              </FlowAgentCardButton>
            )}
            {primary}
          </div>
        </>
      }
    >
      {lines.length > 0 ? (
        <ul className="-mx-1.5 mb-2 max-h-[min(44vh,340px)] space-y-0.5 overflow-y-auto overscroll-contain">
          {lines.map(({ nodeId, text }) => {
            const editing = draft?.target === nodeId;
            const clip = flowAgentItem(document, nodeId, "done");
            const seconds = estimateSpeechSeconds(editing ? typed : text, speed);
            const label = t("flowAgent.film.editLine", { title: clip.title });
            const heading = (
              <span className="block truncate text-xs leading-4 text-muted-foreground">
                {clip.title}
              </span>
            );
            return (
              <li
                key={nodeId}
                data-film-line={editing ? "editing" : "idle"}
                className={cn(
                  "flex items-center gap-2.5 rounded-[10px] border px-1.5 py-1.5 transition-colors",
                  editing
                    ? "border-primary/60 bg-background/60"
                    : "border-transparent hover:bg-accent/40",
                )}
              >
                <span className="w-[34px] shrink-0">
                  <FlowAgentThumbnail item={clip} portrait />
                </span>
                {editing ? (
                  <span className="min-w-0 flex-1">
                    {heading}
                    <InlineText
                      value={text}
                      label={label}
                      maxLength={MAX_LINE}
                      onChange={(next) => setDraft({ target: nodeId, text: next })}
                      onDone={finishEdit(nodeId, text)}
                    />
                  </span>
                ) : (
                  <button
                    type="button"
                    ref={opener(nodeId)}
                    disabled={fixed}
                    aria-label={`${label}: ${text}`}
                    onClick={() => setDraft({ target: nodeId, text })}
                    className="min-w-0 flex-1 rounded-[6px] text-left enabled:cursor-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {heading}
                    <span className="block text-[13px] leading-5 text-foreground wrap-anywhere">
                      {text}
                    </span>
                  </button>
                )}
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {seconds ? `${seconds.toFixed(1)}s` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="space-y-1.5">
        {lines.length > 0 && voice ? (
          <VoiceRow
            voice={voice}
            disabled={fixed}
            onChange={(next) => film.edit({ ...values, voice: next })}
          />
        ) : null}
        {music ? (
          <SettingRow
            icon={MusicNotesIcon}
            className={cn(
              "border border-transparent py-1.5",
              draft?.target === MUSIC && "border-primary/60 bg-background/60",
            )}
          >
            {draft?.target === MUSIC ? (
              <span className="min-w-0 flex-1 pr-1.5">
                <InlineText
                  value={music.description}
                  label={t("flowAgent.film.editMusic")}
                  maxLength={MAX_MUSIC}
                  onChange={(text) => setDraft({ target: MUSIC, text })}
                  onDone={finishEdit(MUSIC, music.description)}
                />
              </span>
            ) : (
              <>
                <span className="line-clamp-2 min-w-0 flex-1 wrap-anywhere">
                  {music.description}
                </span>
                {fixed ? null : (
                  <span className="flex shrink-0">
                    <button
                      type="button"
                      ref={opener(MUSIC)}
                      className={iconButton}
                      aria-label={t("flowAgent.film.editMusic")}
                      onClick={() => setDraft({ target: MUSIC, text: music.description })}
                    >
                      <PencilSimpleIcon className="size-4" />
                    </button>
                    {lines.length > 0 ? (
                      <button
                        type="button"
                        className={iconButton}
                        aria-label={t("flowAgent.film.removeMusic")}
                        onClick={() => film.edit(withText(values, MUSIC, ""))}
                      >
                        <XIcon className="size-3.5" />
                      </button>
                    ) : null}
                  </span>
                )}
              </>
            )}
          </SettingRow>
        ) : null}
        {lines.length > 0 ? (
          <SettingRow icon={ClosedCaptioningIcon} className="pr-3">
            <span className="min-w-0 flex-1 truncate">{t("flowAgent.film.captionLine")}</span>
            <Switch
              className="data-[state=checked]:bg-foreground"
              checked={values.captions}
              disabled={fixed}
              aria-label={t("flowAgent.film.captionLine")}
              onCheckedChange={(captions) => film.edit({ ...values, captions })}
            />
          </SettingRow>
        ) : null}
      </div>
    </FlowAgentCard>
  );
}

function StepRow({
  icon: RowIcon,
  label,
  status,
  active,
}: {
  icon: PhosphorIcon;
  label: string;
  status: string;
  active: boolean;
}) {
  return (
    <li className="flex items-center gap-2.5 text-[13px] leading-5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-foreground/[0.07]">
        <RowIcon className={cn("size-4", !active && "text-muted-foreground")} />
      </span>
      <span className={cn("min-w-0 flex-1 truncate", !active && "text-muted-foreground")}>
        {label}
      </span>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{status}</span>
    </li>
  );
}

const settled = ({ state }: FilmAudioItem) => state !== "queued" && state !== "active";

function FilmProgress({ film }: { film: FlowAgentFilmController }) {
  const { t } = useTranslation("nodeFlow");
  const { job, activeRun, billingEnabled } = film;
  const items = job?.items ?? film.activeItems;
  const voices = items.filter(({ kind }) => kind === "voice");
  const music = items.find(({ kind }) => kind === "music");
  const done = items.filter(settled).length;
  const total = items.length + 1;
  const stopping = job ? job.stopping : activeRun?.status === "stopping";
  if (!job && !stopping && billingEnabled && activeRun?.reason === "INSUFFICIENT_BALANCE")
    return (
      <FlowAgentBalanceCard
        paused
        remaining={activeRun.remainingMicroUsd ?? activeRun.total}
        available={film.availableMicroUsd}
        done={items.filter(({ state }) => state === "done").length}
        total={items.length}
        onRecharge={() => openRechargeDialog("insufficient_balance")}
        onCancel={() => void film.stop()}
      />
    );
  const amount = job ? job.total : (activeRun?.total ?? null);
  const cost = billingEnabled && amount !== null ? formatFilmCost(amount) : "";
  let title = t(cost ? "flowAgent.film.pricedProgress" : "flowAgent.film.progress", {
    done,
    total,
    cost,
  });
  if (stopping) title = t("flowAgent.run.stopping");
  const cutting = done === items.length;
  const musicStatus = {
    queued: "running",
    active: "running",
    done: "done",
    failed: "failed",
    stopped: "failed",
    detached: "done",
  } as const;
  const cutStatus = voices.some((item) => !settled(item)) ? "afterVoice" : "afterMusic";
  return (
    <div className="space-y-2">
      <FlowAgentCard
        label={t("flowAgent.film.title")}
        title={title}
        active
        progress={{ done, total }}
        action={
          stopping || (job && cutting) ? null : (
            <FlowAgentCardButton onClick={() => void film.stop()}>
              {t("flowAgent.film.stop")}
            </FlowAgentCardButton>
          )
        }
      >
        <ul className="space-y-2.5">
          {voices.length > 0 ? (
            <StepRow
              icon={MicrophoneIcon}
              label={t("flowAgent.film.steps.voice")}
              status={t("flowAgent.film.steps.lines", {
                done: voices.filter(({ state }) => state === "done").length,
                total: voices.length,
              })}
              active
            />
          ) : null}
          {music ? (
            <StepRow
              icon={MusicNotesIcon}
              label={t("flowAgent.film.steps.music")}
              status={t(`flowAgent.film.steps.${musicStatus[music.state]}`)}
              active
            />
          ) : null}
          <StepRow
            icon={FilmStripIcon}
            label={t(
              voices.length > 0 ? "flowAgent.film.steps.cut" : "flowAgent.film.steps.cutOnly",
            )}
            status={t(`flowAgent.film.steps.${cutting ? "running" : cutStatus}`)}
            active={cutting}
          />
        </ul>
      </FlowAgentCard>
      {activeRun && !job && !stopping ? (
        <div className="px-1">
          <FlowAgentNote>{t("flowAgent.film.closePage")}</FlowAgentNote>
        </div>
      ) : null}
    </div>
  );
}
