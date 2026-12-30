import { MicrophoneIcon, MusicNotesIcon, WaveformIcon } from "@phosphor-icons/react";
import {
  AUDIO_CLIP_MODELS,
  type AudioClipInput,
  DEFAULT_FILM_VOICE,
  isNodeFlowVoiceAvailable,
  type NodeFlowNode,
  type NodeFlowVoice,
  quoteAudioClipMicroUsd,
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  type TtsModelId,
} from "@repo/shared";
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ComposerPromptWell,
  ComposerSheen,
  floatingComposerClass,
} from "@/components/canvas/floating-surface";
import { ComposerModeTabs } from "@/components/canvas/video-input-mode-select";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Shimmer } from "@/components/ui/shimmer";
import { getApiKeyCopy } from "@/lib/api-keys";
import { useBillingEnabled, useCostLabel } from "@/lib/billing-display";
import { selectDesktopCloud, useDesktopAccountStore } from "@/lib/desktop-account";
import {
  defaultNodeFlowTtsVoiceId,
  listNodeFlowTtsModels,
  listNodeFlowTtsVoices,
  type NodeFlowTtsModel,
  type NodeFlowTtsVoice,
  nodeFlowTtsSupportsSpeed,
  nodeFlowTtsTextLimit,
  quoteNodeFlowTtsMicroUsd,
} from "@/lib/node-flow-tts";
import { nodeFlowVoiceLabel } from "@/lib/node-flow-voices";
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";
import { ComposerFooter, ComposerSubmit } from "./composer-footer";
import { ComposerSettings, SettingsSection, SettingsSwitch } from "./composer-settings";
import { useOptionalNodeFlowUI } from "./context";
import { ToolRange } from "./media-tool-dialog";
import { submitOnEnter } from "./submit-on-enter";
import { nodeFlowWheelGuard } from "./wheel-guard";

export type NodeFlowAudioGenerationInput =
  | AudioClipInput
  | {
      approvedMicroUsd?: number;
      model: TtsModelId;
      text: string;
      voiceId: string;
      speed: number;
      withSubtitles: boolean;
    };

export interface NodeFlowAudioNodePanelProps {
  node: NodeFlowNode;
  upstreamText?: string;
  locked?: boolean;
  generating?: boolean;
  error?: string;
  /** Optional test/embedding injection for the voice list (applies to the selected model). */
  voices?: NodeFlowTtsVoice[];
  /** Optional test/embedding injection for the model list. */
  models?: NodeFlowTtsModel[];
  onGenerate: (input: NodeFlowAudioGenerationInput) => void;
  onUpload: () => void;
}

/** Keep the picked speed inside the provider-supported window shared with the API contract. */
function clampSpeed(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(TTS_SPEED_MAX, Math.max(TTS_SPEED_MIN, value));
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

function startingVoice(node: NodeFlowNode, models: readonly NodeFlowTtsModel[]): NodeFlowVoice {
  const draft = node.draft.audio;
  const wanted = draft?.mode === "voice" ? draft : DEFAULT_FILM_VOICE;
  const model =
    models.find((entry) => entry.id === wanted.model)?.id ?? models[0]?.id ?? wanted.model;
  const voice = { model, voiceId: wanted.voiceId, speed: clampSpeed(wanted.speed) };
  return isNodeFlowVoiceAvailable(voice)
    ? voice
    : { ...voice, voiceId: defaultNodeFlowTtsVoiceId(model) };
}

const MODES = [
  { value: "voice", icon: MicrophoneIcon },
  { value: "music", icon: MusicNotesIcon },
  { value: "effect", icon: WaveformIcon },
] as const;

function VoiceSelect({
  label,
  value,
  options,
  onChange,
  ...props
}: {
  label: string;
  value: string;
  options: readonly { id: string; label: string }[];
  onChange: (value: string) => void;
} & Record<`data-${string}`, string>) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-9 rounded-[8px] text-xs" {...props}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        ref={nodeFlowWheelGuard}
        style={{ zIndex: 300 }}
        className="nodrag nopan nowheel max-h-72"
      >
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * The audio node's composer: a voiceover script, or a description of music or a sound effect.
 * Generation is injected; this never calls the TTS API or the asset pipeline.
 */
export function NodeFlowAudioNodePanel({
  node,
  upstreamText = "",
  locked = false,
  generating: localGenerating = false,
  error,
  voices,
  models,
  onGenerate,
}: NodeFlowAudioNodePanelProps) {
  const { t } = useTranslation("nodeFlow");
  const ui = useOptionalNodeFlowUI();
  const generating = localGenerating || Boolean(ui?.isNodeSubmitting?.(node.id));
  usePricingTariffVersion();
  const costLabel = useCostLabel();
  const billingEnabled = useBillingEnabled();
  const unsupported = useDesktopAccountStore(selectDesktopCloud);
  const textId = useId();
  const modelOptions = useMemo<NodeFlowTtsModel[]>(
    () => models ?? listNodeFlowTtsModels(),
    [models],
  );
  const [start] = useState(() => startingVoice(node, modelOptions));
  const [model, setModel] = useState<TtsModelId>(start.model);
  const pending = ui?.getRunningAudioClip?.(node.id);
  const [choice, setMode] = useState<"voice" | "music" | "effect">("voice");
  const mode = pending?.model ?? choice;
  const [lengths, setDuration] = useState({ music: 30, effect: 5 });
  const duration = pending ? { ...lengths, [pending.model]: pending.durationSeconds } : lengths;
  const [instrumentalChoice, setInstrumental] = useState(true);
  const instrumental = pending?.model === "music" ? pending.instrumental : instrumentalChoice;
  const spec = mode === "voice" ? null : AUDIO_CLIP_MODELS[mode];
  const textLimit = spec?.maxText ?? nodeFlowTtsTextLimit(model);
  const supportsSpeed = nodeFlowTtsSupportsSpeed(model);
  const voiceOptions = useMemo<NodeFlowTtsVoice[]>(
    () =>
      voices ??
      listNodeFlowTtsVoices(model).map(({ id, label }) => ({
        id,
        label: nodeFlowVoiceLabel(t, id, label),
      })),
    [voices, model, t],
  );
  const [drafts, setDrafts] = useState({
    voice: node.draft.audio?.mode === "voice" ? node.draft.prompt : "",
    music: "",
    effect: "",
  });
  const text = pending?.text ?? drafts[mode];
  const [voiceId, setVoiceId] = useState<string>(
    (voiceOptions.find((voice) => voice.id === start.voiceId) ?? voiceOptions[0])?.id ??
      start.voiceId,
  );
  const [speed, setSpeed] = useState(start.speed);
  const [withSubtitles, setWithSubtitles] = useState(false);
  const trimmed = text.trim() || upstreamText.trim();
  const charCount = trimmed.length;
  const englishOnly = mode === "voice" && model === "kokoro" && CJK.test(trimmed);
  const tooLong = charCount > textLimit;
  const quoteMicroUsd =
    tooLong || !billingEnabled || unsupported
      ? null
      : mode === "voice"
        ? quoteNodeFlowTtsMicroUsd(model, charCount)
        : (pending?.approvedMicroUsd ?? quoteAudioClipMicroUsd(mode, duration[mode]).microUsd);
  const canGenerate =
    !locked &&
    !unsupported &&
    !generating &&
    trimmed.length > 0 &&
    !tooLong &&
    (!billingEnabled || quoteMicroUsd !== null);

  const generate = () => {
    if (!canGenerate) return;
    if (mode !== "voice") {
      const clip = {
        text: trimmed,
        durationSeconds: duration[mode],
        approvedMicroUsd: quoteMicroUsd ?? 0,
      };
      onGenerate(
        mode === "music" ? { ...clip, model: mode, instrumental } : { ...clip, model: mode },
      );
      return;
    }
    onGenerate({
      ...(quoteMicroUsd !== null && { approvedMicroUsd: quoteMicroUsd }),
      model,
      text: trimmed,
      voiceId,
      speed: clampSpeed(speed),
      withSubtitles,
    });
  };

  const disabled = locked || generating;
  const price = quoteMicroUsd === null || !trimmed ? null : costLabel(quoteMicroUsd);
  const voiceLabel = voiceOptions.find((voice) => voice.id === voiceId)?.label ?? "";
  const label = t("audioNode.generate");
  return (
    <div className={floatingComposerClass} data-audio-node-panel="true" data-node-composer>
      <ComposerSheen />
      <div className="relative flex items-center px-3.5 pt-2 pb-1">
        <ComposerModeTabs
          disabled={disabled}
          value={mode}
          onChange={setMode}
          options={MODES.map(({ value, icon }) => ({
            value,
            icon,
            label: t(`audioNode.mode.${value}`),
          }))}
        />
      </div>
      <ComposerPromptWell>
        <textarea
          id={textId}
          className="block max-h-40 min-h-[60px] w-full resize-none bg-transparent text-sm leading-relaxed text-foreground outline-hidden placeholder:text-muted-foreground disabled:opacity-60"
          data-audio-tts-text="true"
          aria-label={t(spec ? "audioNode.description" : "audioNode.text")}
          maxLength={textLimit}
          value={text}
          placeholder={upstreamText || t(`audioNode.${mode}Example`)}
          disabled={disabled}
          onChange={(event) => setDrafts({ ...drafts, [mode]: event.target.value })}
          onKeyDown={(event) => submitOnEnter(event, generate)}
        />
        {charCount > textLimit * 0.8 && (
          <span
            data-audio-tts-count="true"
            className={`block pt-1 text-right text-[11px] tabular-nums ${tooLong ? "text-destructive" : "text-muted-foreground"}`}
          >
            {t("audioNode.charCount", { count: charCount, max: textLimit })}
          </span>
        )}
      </ComposerPromptWell>
      {error && (
        <p
          role="alert"
          data-audio-error="true"
          className="break-words px-3.5 pt-1 text-xs text-destructive"
        >
          {error}
        </p>
      )}
      {unsupported && (
        <div
          data-audio-unsupported
          className="flex flex-wrap items-center gap-2 px-3.5 pt-1 text-xs text-muted-foreground"
        >
          <span className="min-w-0 flex-1 basis-48">{getApiKeyCopy("cloudFeature").message}</span>
          <AddApiKeyButton need="cloudFeature" className="h-7" />
        </div>
      )}
      <ComposerFooter>
        {mode === "voice" ? (
          <ComposerSettings
            label={t("selected.settings")}
            summary={[
              voiceLabel,
              supportsSpeed && speed !== 1 && `${clampSpeed(speed).toFixed(1)}×`,
            ]
              .filter(Boolean)
              .join(" · ")}
            disabled={disabled}
            data-audio-settings
          >
            <SettingsSection label={t("audioNode.model")}>
              <VoiceSelect
                data-audio-tts-model="true"
                label={t("audioNode.model")}
                value={model}
                options={modelOptions}
                onChange={(value) => {
                  const next = modelOptions.find((entry) => entry.id === value);
                  if (!next) return;
                  setModel(next.id);
                  setVoiceId(defaultNodeFlowTtsVoiceId(next.id));
                }}
              />
            </SettingsSection>
            <SettingsSection label={t("audioNode.voice")}>
              <VoiceSelect
                data-audio-tts-voice="true"
                label={t("audioNode.voice")}
                value={voiceId}
                options={voiceOptions}
                onChange={(value) => {
                  const next = voiceOptions.find((voice) => voice.id === value);
                  if (next) setVoiceId(next.id);
                }}
              />
            </SettingsSection>
            {supportsSpeed && (
              <SettingsSection>
                <ToolRange
                  data-audio-tts-speed="true"
                  label={t("audioNode.speed")}
                  min={TTS_SPEED_MIN}
                  max={TTS_SPEED_MAX}
                  step={0.1}
                  value={speed}
                  format={(value) => `${clampSpeed(value).toFixed(1)}×`}
                  onChange={(value) => setSpeed(clampSpeed(value))}
                />
              </SettingsSection>
            )}
            <SettingsSection>
              <SettingsSwitch
                label={t("audioNode.subtitles")}
                checked={withSubtitles}
                onChange={setWithSubtitles}
              />
            </SettingsSection>
          </ComposerSettings>
        ) : (
          <ComposerSettings
            label={t("selected.settings")}
            summary={[
              `${duration[mode]}s`,
              mode === "music" && instrumental && t("audioNode.instrumental"),
            ]
              .filter(Boolean)
              .join(" · ")}
            disabled={disabled}
            data-audio-settings
          >
            <SettingsSection>
              <ToolRange
                label={t("audioNode.length")}
                min={spec?.minSeconds ?? 1}
                max={spec?.maxSeconds ?? 30}
                value={duration[mode]}
                format={(value) => `${value}s`}
                onChange={(value) => setDuration({ ...duration, [mode]: value })}
              />
            </SettingsSection>
            {mode === "music" && (
              <SettingsSection>
                <SettingsSwitch
                  label={t("audioNode.instrumental")}
                  checked={instrumental}
                  onChange={setInstrumental}
                />
              </SettingsSection>
            )}
          </ComposerSettings>
        )}
        {generating && (
          <Shimmer
            role="status"
            className="text-xs text-muted-foreground"
            data-audio-generating="true"
          >
            {t("audioNode.generating")}
          </Shimmer>
        )}
        <span className="flex-1" />
        <ComposerSubmit
          kind="run"
          data-audio-tts-generate="true"
          label={price ? `${label} · ${price}` : label}
          price={price}
          disabled={!canGenerate}
          busy={generating}
          onClick={generate}
        />
      </ComposerFooter>
      {englishOnly && (
        <p
          role="status"
          data-audio-english-only
          className="px-3.5 pb-2.5 text-xs text-muted-foreground"
        >
          {t("audioNode.englishOnly")}
        </p>
      )}
    </div>
  );
}
