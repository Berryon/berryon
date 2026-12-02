import {
  marketingVideoGenerateSchema,
  quoteVideoCredits,
  VIDEO_MODEL_REGISTRY,
  type VideoAspectRatio,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { MarketingSelect } from "@/components/ui/marketing-select";
import { Switch } from "@/components/ui/switch";
import { ApiError, api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { getMarketingToolTask, uploadMarketingToolImage } from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { accountCopy } from "../../data/locales/account";
import { componentCopy } from "../../data/locales/components";
import { layerizeUploadCopy } from "../../data/locales/layerize-upload";
import { getLocalizedPath, type MarketingLocale } from "../../lib/i18n";
import {
  ACTIVE_TASK_STATUSES,
  type MarketingToolTaskSummary,
  readStorage,
  removeStorage,
  writeStorage,
} from "../../lib/marketing-tools-api";
import { MarketingAuthModal } from "./MarketingAuthModal";
import {
  type MarketingVideoPreview,
  MarketingVideoPreviewPanel,
} from "./MarketingVideoPreviewPanel";
import {
  MarketingVideoPrivateAvatarModeToggle,
  MarketingVideoPrivateAvatarUploads,
} from "./MarketingVideoPrivateAvatarPanel";
import {
  type MarketingVideoPromptPreset,
  MarketingVideoPromptPresets,
} from "./MarketingVideoPromptPresets";
import { MarketingVideoReferenceSlots } from "./MarketingVideoReferenceSlots";
import { MarketingVideoSettingsFields } from "./MarketingVideoSettingsFields";
import { modelGeneratorCopy } from "./marketing-model-generator-copy";
import { readReferenceImageFile } from "./marketing-tool-reference-image";
import {
  buildPrivateAvatarRequestBody,
  isPrivateAvatarClientTimeout,
  isPrivateAvatarReady,
  type PrivateAvatarConfig,
  type PrivateAvatarMode,
  resolvePrivateAvatarReviewFailure,
  submitPrivateAvatarVideo,
} from "./marketing-video-private-avatar";
import {
  buildMarketingVideoRequestBody,
  createReferenceSlot,
  isBlobUrl,
  isReferenceUploadReady,
  type ReferenceSlot,
  type ReferenceUploadConfig,
  resolveVideoReferenceSlotCount,
  restoreReferenceSlots,
  type VideoRequestBody,
} from "./marketing-video-reference-upload";

type RequestBody = VideoRequestBody;
type PendingRequest = { key: string; body: RequestBody };
type PromptPreset = MarketingVideoPromptPreset;
type Props = {
  initialAspectRatio?: VideoAspectRatio;
  initialDuration?: number;
  initialPrompt?: string;
  initialResolution?: VideoResolution;
  className?: string;
  generateAudio?: boolean;
  /** Shows the native-audio switch for models that support it. Off leaves the historical prop. */
  showAudioToggle?: boolean;
  locale: MarketingLocale;
  modelIds?: readonly VideoModel[];
  preview?: MarketingVideoPreview;
  promptPresets?: readonly PromptPreset[];
  privateAvatar?: PrivateAvatarConfig;
  referenceUpload?: ReferenceUploadConfig;
  slug?: string;
  /** Store `slug` on the task instead of the shared "model-generator" attribution. */
  attributeToSlug?: boolean;
  title?: string;
};

export function MarketingVideoGenerator({
  initialAspectRatio,
  initialDuration,
  initialPrompt = "",
  className = "mx-auto my-12 w-full max-w-7xl scroll-mt-8 px-4 md:px-6",
  generateAudio,
  showAudioToggle = false,
  initialResolution,
  locale,
  modelIds = ["seedance-2.5"],
  preview,
  privateAvatar,
  promptPresets = [],
  referenceUpload,
  slug = "seedance-2-5",
  attributeToSlug = false,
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
  const [referenceSlots, setReferenceSlots] = useState<ReferenceSlot[]>([]);
  const [privateAvatarMode, setPrivateAvatarMode] = useState<PrivateAvatarMode>("photos");
  const [consent, setConsent] = useState(false);
  const [audio, setAudio] = useState(generateAudio ?? true);
  const audioSwitchId = useId();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paywall, setPaywall] = useState<false | "credits" | "subscription">(false);
  const [authOpen, setAuthOpen] = useState(false);
  const submittingRef = useRef(false);
  const promptPresetsRef = useRef(promptPresets);
  promptPresetsRef.current = promptPresets;
  const privateAvatarRef = useRef(privateAvatar);
  privateAvatarRef.current = privateAvatar;
  const referenceSlotsRef = useRef(referenceSlots);
  referenceSlotsRef.current = referenceSlots;
  const referenceOwner = useRef<string | undefined>(userId);
  const owner = useRef(userId);
  owner.current = userId;
  const config = VIDEO_MODEL_REGISTRY[model];
  const referenceRunnerCopy = componentCopy[locale].marketingToolRunner;
  const referenceCopy = referenceRunnerCopy.referenceUpload;
  const photosMode = Boolean(privateAvatar) && privateAvatarMode === "photos";
  const slotConfig: ReferenceUploadConfig | undefined = photosMode
    ? privateAvatar
    : referenceUpload;
  const referenceSlotCount = resolveVideoReferenceSlotCount(slotConfig, model);
  const referenceUploading = referenceSlots.some((slot) => slot.uploading);
  const referenceImages = referenceSlots.map((slot) => slot.url);
  const referenceSubmitReady = isReferenceUploadReady({
    referenceImages,
    referenceUpload: slotConfig,
    slotCount: referenceSlotCount,
  });
  const privateAvatarSubmitReady = photosMode
    ? isPrivateAvatarReady({
        config: privateAvatar,
        consent,
        referenceImages,
        slotCount: referenceSlotCount,
      })
    : true;
  const submitReady = photosMode ? privateAvatarSubmitReady : referenceSubmitReady;
  const audioControl = showAudioToggle && config.supportsAudio;
  const credits = quoteVideoCredits({ modelId: model, duration, resolution }).finalCredits;
  const active = Boolean(taskId && (!task || ACTIVE_TASK_STATUSES.has(task.status)));
  const locked = submitting || active || Boolean(pending) || referenceUploading;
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
    setConsent(false);
    if (!userId) return;
    const previousOwner = referenceOwner.current;
    referenceOwner.current = userId;
    if (previousOwner && previousOwner !== userId) {
      for (const slot of referenceSlotsRef.current) {
        if (slot.previewUrl && isBlobUrl(slot.previewUrl)) URL.revokeObjectURL(slot.previewUrl);
      }
      setReferenceSlots([]);
    }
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
          setAudio(parsed.data.generateAudio ?? true);
          setSelectedPresetId(findVideoPresetIdForRequest(promptPresetsRef.current, parsed.data));
          setReferenceSlots(restoreReferenceSlots(parsed.data.referenceImages));
          if (privateAvatarRef.current) {
            // Consent is never persisted: a restored submission must be re-confirmed.
            setPrivateAvatarMode(parsed.data.referenceImages?.length ? "photos" : "presets");
          }
        }
      } catch {
        removeStorage(`${key}:pending`);
      }
    }
  }, [key, userId]);

  const resumeReferenceUploads = useEffectEvent(() => {
    for (const [index, slot] of referenceSlotsRef.current.entries()) {
      if (slot.file && slot.uploadToken && !slot.url && !slot.uploading && !slot.error) {
        void uploadReference(index, slot.file, slot.uploadToken);
      }
    }
  });

  useEffect(() => {
    if (!userId) return;
    resumeReferenceUploads();
  }, [userId]);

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

  useEffect(
    () => () => {
      for (const slot of referenceSlotsRef.current) {
        if (slot.previewUrl && isBlobUrl(slot.previewUrl)) URL.revokeObjectURL(slot.previewUrl);
      }
    },
    [],
  );

  function setReferenceSlot(index: number, update: (slot: ReferenceSlot) => ReferenceSlot) {
    setReferenceSlots((current) => {
      const next = [...current];
      while (next.length <= index) next.push(createReferenceSlot());
      next[index] = update(next[index]);
      return next;
    });
  }

  function clearPendingRetry() {
    if (!pending) return;
    setPending(null);
    removeStorage(`${key}:pending`);
    setError(null);
  }

  function removeReferenceSlot(index: number) {
    if (submitting || active) return;
    clearPendingRetry();
    const slot = referenceSlotsRef.current[index];
    if (slot?.previewUrl && isBlobUrl(slot.previewUrl)) URL.revokeObjectURL(slot.previewUrl);
    setReferenceSlot(index, () => createReferenceSlot());
  }

  function selectPrivateAvatarMode(nextMode: PrivateAvatarMode) {
    if (submitting || active || referenceUploading || nextMode === privateAvatarMode) return;
    // A pending photo-mode retry must not leak its uploads into the text-to-video endpoint.
    clearPendingRetry();
    setPrivateAvatarMode(nextMode);
  }

  async function uploadReference(index: number, file: File, token: string) {
    setReferenceSlot(index, (slot) =>
      slot.uploadToken === token ? { ...slot, error: null, uploading: true } : slot,
    );
    try {
      const url = await uploadMarketingToolImage(file);
      setReferenceSlot(index, (slot) =>
        slot.uploadToken === token
          ? { ...slot, error: null, file: null, uploading: false, url }
          : slot,
      );
    } catch {
      setReferenceSlot(index, (slot) =>
        slot.uploadToken === token
          ? { ...slot, error: copy.error, file: null, uploading: false, url: null }
          : slot,
      );
    }
  }

  async function handleReferenceFileChange(index: number, file: File | null) {
    if (!file) {
      removeReferenceSlot(index);
      return;
    }
    if (submitting || active) return;
    clearPendingRetry();
    const existing = referenceSlotsRef.current[index];
    if (existing?.previewUrl && isBlobUrl(existing.previewUrl)) {
      URL.revokeObjectURL(existing.previewUrl);
    }
    const token = crypto.randomUUID();
    setReferenceSlot(index, () => ({
      ...createReferenceSlot(),
      uploading: false,
      uploadToken: token,
    }));
    const result = await readReferenceImageFile(file);
    if (referenceSlotsRef.current[index]?.uploadToken !== token) {
      if (!result.error) URL.revokeObjectURL(result.previewUrl);
      return;
    }
    if (result.error) {
      setReferenceSlot(index, (slot) =>
        slot.uploadToken === token
          ? { ...slot, error: referenceRunnerCopy.errors[result.error] }
          : slot,
      );
      return;
    }
    setReferenceSlot(index, (slot) =>
      slot.uploadToken === token
        ? {
            ...slot,
            error: null,
            file: result.file,
            fileName: result.fileName,
            previewUrl: result.previewUrl,
          }
        : slot,
    );
    if (userId) void uploadReference(index, result.file, token);
    else setAuthOpen(true);
  }

  function applyPromptPreset(preset: PromptPreset) {
    setSelectedPresetId(preset.id);
    setPrompt(preset.prompt);
    const selection = resolveVideoPresetSelection(preset, model, modelIds);
    if (selection.model !== model) selectModel(selection.model);
    if (selection.duration !== undefined) setDuration(selection.duration);
    if (selection.aspectRatio !== undefined) setAspectRatio(selection.aspectRatio);
    if (selection.resolution !== undefined) setResolution(selection.resolution);
  }

  function selectModel(nextModel: VideoModel) {
    const next = VIDEO_MODEL_REGISTRY[nextModel];
    setModel(nextModel);
    setDuration(next.supportedDurations[0]);
    setAspectRatio(next.supportedAspectRatios[0]);
    setResolution(getDefaultResolution(next.supportedResolutions));
    const nextSlotCount = resolveVideoReferenceSlotCount(referenceUpload, nextModel);
    const dropped = referenceSlotsRef.current.slice(nextSlotCount);
    for (const slot of dropped) {
      if (slot.previewUrl && isBlobUrl(slot.previewUrl)) URL.revokeObjectURL(slot.previewUrl);
    }
    if (dropped.length > 0) setReferenceSlots(referenceSlotsRef.current.slice(0, nextSlotCount));
  }

  async function generate() {
    if (submittingRef.current || active) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    if (referenceUploading || !submitReady) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setPaywall(false);
    try {
      if (await promptFirstPurchase(userId)) return;
      if (owner.current !== userId) return;
      const request = pending ?? {
        key: crypto.randomUUID(),
        body: buildMarketingVideoRequestBody({
          prompt: prompt.trim(),
          model,
          duration,
          aspectRatio,
          resolution,
          referenceImages: referenceSlots.slice(0, referenceSlotCount).map((slot) => slot.url),
          generateAudio: audioControl ? audio : generateAudio,
        }),
      };
      setPending(request);
      writeStorage(`${key}:pending`, JSON.stringify(request));
      let response: { task: MarketingToolTaskSummary };
      if (privateAvatar && photosMode) {
        // Consent is not persisted with the pending request, so it is attached only at submit.
        const privateAvatarBody = buildPrivateAvatarRequestBody({
          prompt: request.body.prompt,
          model: request.body.model,
          duration: request.body.duration,
          aspectRatio: request.body.aspectRatio,
          resolution: request.body.resolution,
          generateAudio: request.body.generateAudio,
          referenceImages: request.body.referenceImages ?? [],
          consent,
          toolSlug: slug,
        });
        if (!privateAvatarBody) {
          setError(copy.rejected);
          setPending(null);
          removeStorage(`${key}:pending`);
          return;
        }
        response = await submitGenerationCommand(
          (headers) => submitPrivateAvatarVideo(privateAvatarBody, headers),
          request.key,
        );
      } else {
        response = await submitGenerationCommand(
          (headers) =>
            unwrap(
              api.api["marketing-tools"].video.$post(
                {
                  json: marketingVideoGenerateSchema.parse(
                    attributeToSlug ? { ...request.body, toolSlug: slug } : request.body,
                  ),
                },
                { headers },
              ),
            ),
          request.key,
        );
      }
      writeStorage(`${key}:task`, response.task.id);
      removeStorage(`${key}:pending`);
      if (owner.current !== userId) return;
      setPending(null);
      setTask(response.task);
      setTaskId(response.task.id);
    } catch (generationError) {
      if (owner.current !== userId) return;
      const apiError = generationError instanceof ApiError ? generationError : null;
      const reviewFailure =
        privateAvatar && photosMode
          ? (resolvePrivateAvatarReviewFailure({
              code: apiError?.code,
              status: apiError?.status,
              copy: privateAvatar,
            }) ??
            (isPrivateAvatarClientTimeout(generationError)
              ? {
                  kind: "timeout" as const,
                  message: privateAvatar.timeoutMessage,
                  retryable: true,
                }
              : null))
          : null;
      const definitive =
        apiError !== null &&
        ([
          "BAD_REQUEST",
          "INVALID_VIDEO_PARAMETERS",
          "UNAUTHORIZED",
          "INSUFFICIENT_CREDITS",
          "PAYMENT_REQUIRED",
          "SUBSCRIPTION_REQUIRED",
          "ACTIVE_GENERATION_LIMIT_REACHED",
          "GENERATION_CONTENT_BLOCKED",
        ].includes(apiError.code ?? "") ||
          // A refused review will refuse the same photos again: do not keep a retry pending.
          (reviewFailure !== null && !reviewFailure.retryable) ||
          apiError.status === 400);
      if (definitive) {
        setPending(null);
        removeStorage(`${key}:pending`);
      }
      const submissionError = reviewFailure
        ? { message: reviewFailure.message, paywall: false as const }
        : resolveMarketingVideoSubmissionError({
            code: apiError?.code,
            copy,
            definitive,
          });
      setPaywall(submissionError.paywall);
      setError(submissionError.message);
      if (apiError?.code === "UNAUTHORIZED") setAuthOpen(true);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  let buttonText: string = userId ? copy.generate : copy.login;
  if (pending) buttonText = copy.retry;
  if (submitting) {
    buttonText = privateAvatar && photosMode ? privateAvatar.reviewingLabel : copy.busy;
  }
  if (active) buttonText = copy.busy;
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
            {privateAvatar ? (
              <MarketingVideoPrivateAvatarModeToggle
                config={privateAvatar}
                disabled={submitting || active || referenceUploading}
                mode={privateAvatarMode}
                onModeChange={selectPrivateAvatarMode}
              />
            ) : null}
            {modelIds.length > 1 ? (
              <label className="mt-5 grid gap-2 text-sm" htmlFor={`${slug}-model`}>
                {generatorCopy.model}
                <MarketingSelect
                  disabled={locked}
                  id={`${slug}-model`}
                  onValueChange={(value) => selectModel(value as VideoModel)}
                  options={modelIds.map((modelId) => ({
                    label: VIDEO_MODEL_REGISTRY[modelId].name,
                    value: modelId,
                  }))}
                  value={model}
                />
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
            {promptPresets.length > 1 && (!photosMode || privateAvatar?.showPresetsInPhotosMode) ? (
              <MarketingVideoPromptPresets
                disabled={locked}
                onSelect={applyPromptPreset}
                presets={promptPresets}
                selectedPresetId={selectedPresetId}
              />
            ) : null}
            {!privateAvatar && slotConfig && referenceSlotCount > 0 ? (
              <MarketingVideoReferenceSlots
                copy={{ ...referenceCopy, body: slotConfig.body, title: slotConfig.title }}
                disabled={locked}
                onFileChange={handleReferenceFileChange}
                onRemove={removeReferenceSlot}
                removeAriaLabel={layerizeUploadCopy[locale].remove}
                slotCount={referenceSlotCount}
                slots={referenceSlots}
                slug={slug}
              />
            ) : null}
            {privateAvatar && photosMode ? (
              <MarketingVideoPrivateAvatarUploads
                config={privateAvatar}
                consent={consent}
                disabled={locked}
                onConsentChange={setConsent}
                onFileChange={handleReferenceFileChange}
                onRemoveSlot={removeReferenceSlot}
                referenceCopy={referenceCopy}
                removeAriaLabel={layerizeUploadCopy[locale].remove}
                reviewing={submitting}
                slotCount={referenceSlotCount}
                slots={referenceSlots}
                slug={slug}
              />
            ) : null}
            <MarketingVideoSettingsFields
              aspectRatio={aspectRatio}
              credits={credits}
              creditsLabel={generatorCopy.credits}
              duration={duration}
              durationLabel={copy.duration}
              locked={locked}
              onAspectRatioChange={setAspectRatio}
              onDurationChange={setDuration}
              onResolutionChange={setResolution}
              ratioLabel={copy.ratio}
              resolution={resolution}
              resolutionLabel={generatorCopy.resolution}
              resolutions={config.supportedResolutions}
              secondsLabel={copy.seconds}
              supportedAspectRatios={config.supportedAspectRatios}
              supportedDurations={config.supportedDurations}
            />
            {audioControl ? (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-muted/55 px-3 py-2 text-sm">
                <span id={`${slug}-audio-label`}>{copy.audio}</span>
                <Switch
                  aria-labelledby={`${slug}-audio-label`}
                  checked={audio}
                  data-testid={`${slug}-audio`}
                  disabled={locked}
                  id={audioSwitchId}
                  onCheckedChange={setAudio}
                />
              </div>
            ) : null}
            <button
              className="mt-5 h-12 rounded-xl bg-primary px-6 font-semibold text-primary-foreground text-sm disabled:opacity-40"
              disabled={
                isPending ||
                submitting ||
                active ||
                !prompt.trim() ||
                (Boolean(userId) && (referenceUploading || !submitReady))
              }
              type="submit"
            >
              {buttonText}
            </button>
            {error ? (
              <p
                className="mt-3 text-destructive text-sm"
                data-testid="model-generator-error"
                role="alert"
              >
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

          <MarketingVideoPreviewPanel
            active={active}
            activePreview={activePreview}
            busyLabel={copy.busy}
            configName={config.name}
            downloadLabel={copy.download}
            emptyLabel={copy.empty}
            resolution={resolution}
            resultUrl={result?.url}
            submitting={submitting}
          />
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
