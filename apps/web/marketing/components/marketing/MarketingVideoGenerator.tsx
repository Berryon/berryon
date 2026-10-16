import {
  marketingVideoGenerateSchema,
  quoteVideoCredits,
  VIDEO_MODEL_REGISTRY,
  type VideoAspectRatio,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { ApiError, api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { generationCommandHeaders } from "@/lib/generation-command-headers";
import { getMarketingToolTask } from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { accountCopy } from "../../data/locales/account";
import { componentCopy } from "../../data/locales/components";
import { getLocalizedPath, type MarketingLocale } from "../../lib/i18n";
import { marketingAssetUrl } from "../../lib/marketing-assets";
import {
  ACTIVE_TASK_STATUSES,
  type MarketingToolTaskSummary,
  readStorage,
  removeStorage,
  writeStorage,
} from "../../lib/marketing-tools-api";
import { MarketingAuthModal } from "./MarketingAuthModal";
import { modelGeneratorCopy } from "./marketing-model-generator-copy";

type RequestBody = {
  prompt: string;
  model: VideoModel;
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
};
type PendingRequest = { key: string; body: RequestBody };
type VideoPreview = { alt: string; poster?: string; src: string };
type PromptPreset = {
  aspectRatio?: VideoAspectRatio;
  id: string;
  modelId?: VideoModel;
  preview?: VideoPreview;
  prompt: string;
  duration?: number;
  resolution?: VideoResolution;
  title: string;
};
type Props = {
  initialAspectRatio?: VideoAspectRatio;
  initialDuration?: number;
  initialPrompt?: string;
  initialResolution?: VideoResolution;
  className?: string;
  locale: MarketingLocale;
  modelIds?: readonly VideoModel[];
  preview?: { alt: string; poster?: string; src: string };
  promptPresets?: readonly PromptPreset[];
  slug?: string;
  title?: string;
};

export function MarketingVideoGenerator({
  initialAspectRatio,
  initialDuration,
  initialPrompt = "",
  className = "mx-auto my-12 w-full max-w-7xl scroll-mt-8 px-4 md:px-6",
  initialResolution,
  locale,
  modelIds = ["seedance-2.5"],
  preview,
  promptPresets = [],
  slug = "seedance-2-5",
  title,
}: Props) {
  const generatorCopy = modelGeneratorCopy[locale];
  const copy = generatorCopy.video;
  const { data: session, isPending, refetch } = useSession();
  const userId = session?.user.id;
  const key = `berryon:${slug}:${userId ?? "guest"}`;
  const fallbackModel = modelIds[0] ?? "seedance-2.5";
  const firstPreset = promptPresets[0];
  const initialSelection = firstPreset
    ? resolveVideoPresetSelection(firstPreset, fallbackModel, modelIds)
    : null;
  const initialModel = initialSelection?.model ?? fallbackModel;
  const initialConfig = VIDEO_MODEL_REGISTRY[initialModel];
  const [model, setModel] = useState<VideoModel>(initialModel);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [duration, setDuration] = useState(
    initialSelection?.duration ??
      (initialDuration && initialConfig.supportedDurations.includes(initialDuration)
        ? initialDuration
        : initialConfig.supportedDurations[0]),
  );
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>(
    initialSelection?.aspectRatio ??
      (initialAspectRatio && initialConfig.supportedAspectRatios.includes(initialAspectRatio)
        ? initialAspectRatio
        : initialConfig.supportedAspectRatios[0]),
  );
  const [resolution, setResolution] = useState<VideoResolution | undefined>(
    initialSelection?.resolution ??
      (initialResolution && initialConfig.supportedResolutions?.includes(initialResolution)
        ? initialResolution
        : getDefaultResolution(initialConfig.supportedResolutions)),
  );
  const [selectedPresetId, setSelectedPresetId] = useState(promptPresets[0]?.id);
  const [task, setTask] = useState<MarketingToolTaskSummary | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paywall, setPaywall] = useState<false | "credits" | "subscription">(false);
  const [authOpen, setAuthOpen] = useState(false);
  const submittingRef = useRef(false);
  const promptPresetsRef = useRef(promptPresets);
  promptPresetsRef.current = promptPresets;
  const owner = useRef(userId);
  owner.current = userId;
  const config = VIDEO_MODEL_REGISTRY[model];
  const credits = quoteVideoCredits({ modelId: model, duration, resolution }).finalCredits;
  const active = Boolean(taskId && (!task || ACTIVE_TASK_STATUSES.has(task.status)));
  const locked = submitting || active || Boolean(pending);
  const result =
    task?.status === "succeeded"
      ? task.results?.find((item) => item.mediaType === "video")
      : undefined;
  const selectedPreset = promptPresets.find((preset) => preset.id === selectedPresetId);
  const hasPresetPreview = promptPresets.some((preset) => preset.preview);
  const activePreview =
    (selectedPreset && resolveVideoPresetSelection(selectedPreset, model, modelIds).preview) ??
    (hasPresetPreview ? undefined : preview);

  useEffect(() => {
    setTask(null);
    setError(null);
    setPaywall(false);
    setTaskId(userId ? readStorage(`${key}:task`) : null);
    setPending(null);
    if (!userId) return;
    const saved = readStorage(`${key}:pending`);
    if (saved) {
      try {
        const value = JSON.parse(saved) as PendingRequest;
        const parsed = marketingVideoGenerateSchema.safeParse(value.body);
        if (typeof value.key === "string" && parsed.success) {
          setPending({ key: value.key, body: parsed.data });
          setPrompt(parsed.data.prompt);
          setModel(parsed.data.model);
          setDuration(parsed.data.duration);
          setAspectRatio(parsed.data.aspectRatio);
          setResolution(parsed.data.resolution);
          setSelectedPresetId(findVideoPresetIdForRequest(promptPresetsRef.current, parsed.data));
        }
      } catch {
        removeStorage(`${key}:pending`);
      }
    }
  }, [key, userId]);

  useEffect(() => {
    if (!taskId || !userId) return;
    return pollTask(
      async () => {
        const next = await getMarketingToolTask(taskId);
        if (!next) throw new Error(copy.missing);
        return next;
      },
      (next) => {
        setTask(next);
        setError(null);
      },
      (pollError) => {
        const missing = pollError instanceof Error && pollError.message === copy.missing;
        setError(missing ? copy.missing : copy.pollingError);
        if (missing) {
          setTaskId(null);
          removeStorage(`${key}:task`);
        }
      },
      4000,
    );
  }, [taskId, userId, key, copy]);

  function selectModel(nextModel: VideoModel) {
    const next = VIDEO_MODEL_REGISTRY[nextModel];
    setModel(nextModel);
    setDuration(next.supportedDurations[0]);
    setAspectRatio(next.supportedAspectRatios[0]);
    setResolution(getDefaultResolution(next.supportedResolutions));
  }

  async function generate() {
    if (submittingRef.current || active) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setPaywall(false);
    try {
      if (await promptFirstPurchase(userId)) return;
      if (owner.current !== userId) return;
      const request = pending ?? {
        key: crypto.randomUUID(),
        body: { prompt: prompt.trim(), model, duration, aspectRatio, resolution },
      };
      setPending(request);
      writeStorage(`${key}:pending`, JSON.stringify(request));
      const response = await unwrap(
        api.api["marketing-tools"].video.$post(
          { json: marketingVideoGenerateSchema.parse(request.body) },
          { headers: { ...(await generationCommandHeaders()), "Idempotency-Key": request.key } },
        ),
      );
      writeStorage(`${key}:task`, response.task.id);
      removeStorage(`${key}:pending`);
      if (owner.current !== userId) return;
      setPending(null);
      setTask(response.task);
      setTaskId(response.task.id);
    } catch (generationError) {
      if (owner.current !== userId) return;
      const definitive =
        generationError instanceof ApiError &&
        [
          "BAD_REQUEST",
          "INVALID_VIDEO_PARAMETERS",
          "UNAUTHORIZED",
          "INSUFFICIENT_CREDITS",
          "PAYMENT_REQUIRED",
          "SUBSCRIPTION_REQUIRED",
          "ACTIVE_GENERATION_LIMIT_REACHED",
          "GENERATION_CONTENT_BLOCKED",
        ].includes(generationError.code ?? "");
      if (definitive) {
        setPending(null);
        removeStorage(`${key}:pending`);
      }
      const submissionError = resolveMarketingVideoSubmissionError({
        code: generationError instanceof ApiError ? generationError.code : undefined,
        copy,
        definitive,
      });
      setPaywall(submissionError.paywall);
      setError(submissionError.message);
      if (generationError instanceof ApiError && generationError.code === "UNAUTHORIZED")
        setAuthOpen(true);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  let buttonText: string = userId ? copy.generate : copy.login;
  if (pending) buttonText = copy.retry;
  if (submitting || active) buttonText = copy.busy;
  return (
    <section className={className} data-testid="model-generator" id="model-generator">
      <div className="public-tool-workbench overflow-hidden rounded-[1.75rem] border border-border/75 bg-card/45 p-4 shadow-[0_28px_110px_rgba(0,0,0,0.12)]">
        <div className="public-tool-grid">
          <form
            className="flex min-w-0 flex-col rounded-[1.35rem] bg-background/70 p-5"
            onSubmit={(event) => {
              event.preventDefault();
              void generate();
            }}
          >
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {generatorCopy.console}
            </p>
            <h2 className="mt-2 font-serif text-3xl leading-tight">{title ?? config.name}</h2>
            {modelIds.length > 1 ? (
              <label className="mt-5 grid gap-2 text-sm" htmlFor={`${slug}-model`}>
                {generatorCopy.model}
                <select
                  className="h-11 rounded-xl border border-input bg-background px-3"
                  disabled={locked}
                  id={`${slug}-model`}
                  onChange={(event) => selectModel(event.currentTarget.value as VideoModel)}
                  value={model}
                >
                  {modelIds.map((modelId) => (
                    <option key={modelId} value={modelId}>
                      {VIDEO_MODEL_REGISTRY[modelId].name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="mt-5 grid gap-2 text-sm" htmlFor={`${slug}-prompt`}>
              {copy.prompt}
              <textarea
                className="public-tool-textarea w-full rounded-xl border border-input bg-background p-4 text-sm leading-6 disabled:opacity-60"
                disabled={locked}
                id={`${slug}-prompt`}
                maxLength={6000}
                onChange={(event) => setPrompt(event.currentTarget.value)}
                placeholder={copy.promptPlaceholder}
                required
                value={prompt}
              />
            </label>
            {promptPresets.length > 1 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {promptPresets.map((preset) => (
                  <button
                    className={
                      preset.id === selectedPresetId
                        ? "rounded-full bg-primary px-3 py-1.5 text-left text-primary-foreground text-xs"
                        : "rounded-full border border-border px-3 py-1.5 text-left text-xs hover:bg-muted"
                    }
                    disabled={locked}
                    key={preset.id}
                    onClick={() => {
                      setSelectedPresetId(preset.id);
                      setPrompt(preset.prompt);
                      const selection = resolveVideoPresetSelection(preset, model, modelIds);
                      if (selection.model !== model) selectModel(selection.model);
                      if (selection.duration !== undefined) setDuration(selection.duration);
                      if (selection.aspectRatio !== undefined)
                        setAspectRatio(selection.aspectRatio);
                      if (selection.resolution !== undefined) setResolution(selection.resolution);
                    }}
                    type="button"
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <label className="grid gap-1.5">
                {copy.duration}
                <select
                  className="h-10 rounded-xl border border-input bg-background px-3"
                  disabled={locked}
                  onChange={(event) => setDuration(Number(event.currentTarget.value))}
                  value={duration}
                >
                  {config.supportedDurations.map((value) => (
                    <option key={value} value={value}>
                      {value}
                      {copy.seconds}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5">
                {copy.ratio}
                <select
                  className="h-10 rounded-xl border border-input bg-background px-3"
                  disabled={locked}
                  onChange={(event) =>
                    setAspectRatio(event.currentTarget.value as VideoAspectRatio)
                  }
                  value={aspectRatio}
                >
                  {config.supportedAspectRatios.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              {config.supportedResolutions?.length ? (
                <label className="grid gap-1.5">
                  {generatorCopy.resolution}
                  <select
                    className="h-10 rounded-xl border border-input bg-background px-3"
                    disabled={locked}
                    onChange={(event) =>
                      setResolution(event.currentTarget.value as VideoResolution)
                    }
                    value={resolution}
                  >
                    {config.supportedResolutions.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              <div className="grid gap-1.5 rounded-xl bg-muted/55 px-3 py-2">
                <span className="text-muted-foreground">{generatorCopy.credits}</span>
                <strong>{credits}</strong>
              </div>
            </div>
            <button
              className="mt-5 h-12 rounded-xl bg-primary px-6 font-semibold text-primary-foreground text-sm disabled:opacity-40"
              disabled={isPending || submitting || active || !prompt.trim()}
              type="submit"
            >
              {buttonText}
            </button>
            {error ? (
              <p className="mt-3 text-destructive text-sm" role="alert">
                {error}
              </p>
            ) : null}
            {paywall ? (
              <a
                className="mt-2 text-sm underline"
                href={getLocalizedPath(`/pricing?tab=${paywall}`, locale)}
              >
                {paywall === "subscription" ? copy.plans : accountCopy[locale].buyCredits}
              </a>
            ) : null}
          </form>

          <div className="min-w-0">
            <div
              aria-live="polite"
              className="public-tool-preview relative overflow-hidden rounded-[1.35rem] bg-black"
            >
              {result ? (
                <video
                  className="public-tool-media"
                  controls
                  muted
                  playsInline
                  preload="metadata"
                  src={result.url}
                />
              ) : activePreview && !active && !submitting ? (
                <video
                  aria-label={activePreview.alt}
                  autoPlay
                  className="public-tool-media"
                  controls
                  loop
                  muted
                  playsInline
                  poster={
                    activePreview.poster ? marketingAssetUrl(activePreview.poster) : undefined
                  }
                  preload="metadata"
                  src={marketingAssetUrl(activePreview.src)}
                />
              ) : (
                <div className="flex h-full items-center justify-center p-6 text-center text-sm text-white/65">
                  {active || submitting ? copy.busy : copy.empty}
                </div>
              )}
              <div className="pointer-events-none absolute top-4 left-4 rounded-full bg-black/65 px-3 py-1.5 text-white text-xs backdrop-blur">
                {config.name}
                {resolution ? ` · ${resolution}` : ""}
              </div>
            </div>
            {result ? (
              <a
                className="mt-4 inline-block text-sm underline"
                href={result.url}
                rel="noreferrer"
                target="_blank"
              >
                {copy.download}
              </a>
            ) : null}
          </div>
        </div>
        {task?.status === "failed" ? (
          <p className="mt-4 text-destructive text-sm">{copy.failed}</p>
        ) : null}
      </div>
      <MarketingAuthModal
        copy={componentCopy[locale].marketingToolRunner.auth}
        onAuthenticated={async () => {
          await refetch();
          setAuthOpen(false);
        }}
        onOpenChange={setAuthOpen}
        open={authOpen && !session}
      />
    </section>
  );
}

const MARKETING_VIDEO_CREDIT_ERROR_CODES = new Set(["INSUFFICIENT_CREDITS", "PAYMENT_REQUIRED"]);

export function resolveMarketingVideoSubmissionError(input: {
  code?: string;
  copy: {
    error: string;
    paywall: string;
    queueFull: string;
    rejected: string;
    subscriptionRequired: string;
  };
  definitive: boolean;
}): { message: string; paywall: false | "credits" | "subscription" } {
  if (input.code === "SUBSCRIPTION_REQUIRED") {
    return { message: input.copy.subscriptionRequired, paywall: "subscription" };
  }
  if (input.code && MARKETING_VIDEO_CREDIT_ERROR_CODES.has(input.code)) {
    return { message: input.copy.paywall, paywall: "credits" };
  }
  if (input.code === "ACTIVE_GENERATION_LIMIT_REACHED") {
    return { message: input.copy.queueFull, paywall: false };
  }
  return {
    message: input.definitive ? input.copy.rejected : input.copy.error,
    paywall: false,
  };
}

function getDefaultResolution(resolutions: readonly VideoResolution[] | undefined) {
  if (!resolutions?.length) return undefined;
  return resolutions.includes("720p") ? "720p" : resolutions[0];
}

export function resolveVideoPresetSelection(
  preset: PromptPreset,
  currentModel: VideoModel,
  modelIds: readonly VideoModel[],
) {
  const model = preset.modelId && modelIds.includes(preset.modelId) ? preset.modelId : currentModel;
  const config = VIDEO_MODEL_REGISTRY[model];
  return {
    aspectRatio:
      preset.aspectRatio && config.supportedAspectRatios.includes(preset.aspectRatio)
        ? preset.aspectRatio
        : undefined,
    duration:
      preset.duration && config.supportedDurations.includes(preset.duration)
        ? preset.duration
        : undefined,
    model,
    preview: preset.preview,
    resolution:
      preset.resolution && config.supportedResolutions?.includes(preset.resolution)
        ? preset.resolution
        : undefined,
  };
}

export function findVideoPresetIdForRequest(
  presets: readonly PromptPreset[],
  request: Pick<RequestBody, "aspectRatio" | "duration" | "model" | "prompt" | "resolution">,
) {
  return (
    presets.find(
      (preset) =>
        preset.prompt === request.prompt &&
        (!preset.modelId || preset.modelId === request.model) &&
        (!preset.duration || preset.duration === request.duration) &&
        (!preset.aspectRatio || preset.aspectRatio === request.aspectRatio) &&
        (!preset.resolution || preset.resolution === request.resolution),
    )?.id ?? ""
  );
}
