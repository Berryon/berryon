import {
  marketingVideoGenerateSchema,
  type PublicVideoInputTab,
  quoteVideoCredits,
  resolvePublicVideoInputTabs,
  resolvePublicVideoMaxReferenceImages,
  resolveVideoAspectRatiosForMode,
  resolveVideoDuration,
  VIDEO_MODEL_REGISTRY,
  type VideoAspectRatio,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { insertPromptToken } from "@/components/public/insert-prompt-token";
import {
  PublicFramePairPicker,
  type PublicFrameSlotState,
} from "@/components/public/public-frame-pair-picker";
import { publicMediaUiCopy } from "@/components/public/public-media-copy";
import {
  type PublicModelGeneratorModeTabs,
  type PublicModelGeneratorPaywall,
  PublicModelGeneratorShell,
} from "@/components/public/public-model-generator-shell";
import {
  type PublicReferenceClipItem,
  type PublicReferenceImageItem,
  PublicReferenceMediaDock,
} from "@/components/public/public-reference-media-dock";
import { MarketingSelect } from "@/components/ui/marketing-select";
import { Switch } from "@/components/ui/switch";
import { ApiError, api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import {
  uploadMarketingReferenceMedia,
  uploadMarketingToolImage,
} from "@/lib/marketing-tool-client";
import { componentCopy } from "../../data/locales/components";
import { layerizeUploadCopy } from "../../data/locales/layerize-upload";
import type { MarketingLocale } from "../../lib/i18n";
import { readStorage, removeStorage, writeStorage } from "../../lib/marketing-tools-api";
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
import { useMarketingGenerationTask } from "./use-marketing-generation-task";
import {
  buildCapabilityVideoRequest,
  clampVideoSelectionForModel,
  readClipSeconds,
  resolveVideoCapabilitySubmitBlock,
  type VideoCapabilityBlock,
  type VideoClipRef,
} from "./video-capability-request";

export type VideoGeneratorCopyOverrides = {
  audio?: string;
  audioNote?: string;
  duration?: string;
  firstFrame?: string;
  generatorTitle?: string;
  lastFrame?: string;
  modes?: Record<PublicVideoInputTab, string>;
  prompt?: string;
  promptPlaceholder?: string;
  ratio?: string;
  referenceNote?: string;
  resolution?: string;
  seconds?: string;
};

type RequestBody = VideoRequestBody;
type PendingRequest = { key: string; body: RequestBody };
type PromptPreset = MarketingVideoPromptPreset;
type FrameItem = { previewUrl: string; uploading: boolean; url: string | null };
type UploadedImageItem = {
  id: string;
  name: string;
  previewUrl: string;
  uploading: boolean;
  url: string | null;
};
type UploadedClipItem = {
  id: string;
  name: string;
  previewUrl: string;
  seconds: number;
  uploading: boolean;
  url: string | null;
};

export type MarketingVideoGeneratorProps = {
  initialAspectRatio?: VideoAspectRatio;
  initialDuration?: number;
  initialPrompt?: string;
  initialResolution?: VideoResolution;
  className?: string;
  generateAudio?: boolean;
  /** Forces the native-audio switch on for audio-capable models even if generateAudio is false. */
  showAudioToggle?: boolean;
  locale: MarketingLocale;
  /** Optional localized copy overrides (e.g. MAGI-2 page-specific helper notes). */
  magi2Copy?: VideoGeneratorCopyOverrides;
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

/**
 * Unified, capability-driven public video generator.
 * Derives input modes (Text / First frame / References), parameter controls, reference limits,
 * audio toggles, validation, and pricing directly from `VIDEO_MODEL_REGISTRY[model]`.
 */
export function MarketingVideoGenerator({
  initialAspectRatio,
  initialDuration,
  initialPrompt = "",
  className = "mx-auto my-12 w-full max-w-352 scroll-mt-8 px-4 md:px-6",
  generateAudio,
  showAudioToggle = false,
  initialResolution,
  locale,
  magi2Copy,
  modelIds = ["seedance-2.5"],
  preview,
  privateAvatar,
  promptPresets = [],
  referenceUpload,
  slug = "seedance-2-5",
  attributeToSlug = false,
  title,
}: MarketingVideoGeneratorProps) {
  const generatorCopy = modelGeneratorCopy[locale];
  const copy = generatorCopy.video;
  const mediaCopy = publicMediaUiCopy[locale];
  const { data: session, isPending, refetch } = useSession();
  const userId = session?.user.id;
  const storagePrefix = `berryon:${slug}`;
  const key = `${storagePrefix}:${userId ?? "guest"}`;
  const fallbackModel = modelIds[0] ?? "seedance-2.5";
  const firstPreset = promptPresets[0];
  const initialSelection = firstPreset
    ? resolveVideoPresetSelection(firstPreset, fallbackModel, modelIds)
    : null;
  const initialModel = initialSelection?.model ?? fallbackModel;
  const initialConfig = VIDEO_MODEL_REGISTRY[initialModel];

  const [model, setModel] = useState<VideoModel>(initialModel);
  const [inputMode, setInputMode] = useState<PublicVideoInputTab>("text");
  const [prompt, setPrompt] = useState(initialPrompt);
  const [duration, setDuration] = useState(
    initialSelection?.duration ??
      (initialDuration && initialConfig.supportedDurations.includes(initialDuration)
        ? initialDuration
        : resolveVideoDuration(initialConfig)),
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
  const [pending, setPending] = useState<PendingRequest | null>(null);
  const [referenceSlots, setReferenceSlots] = useState<ReferenceSlot[]>([]);
  const [privateAvatarMode, setPrivateAvatarMode] = useState<PrivateAvatarMode>("photos");
  const [consent, setConsent] = useState(false);
  const [audio, setAudio] = useState(generateAudio ?? true);
  const audioSwitchId = useId();
  const [paywall, setPaywall] = useState<PublicModelGeneratorPaywall>(false);
  const [authOpen, setAuthOpen] = useState(false);

  // Capability-driven frame & multimodal reference media state shared across all video models.
  const [firstFrame, setFirstFrame] = useState<FrameItem | null>(null);
  const [lastFrame, setLastFrame] = useState<FrameItem | null>(null);
  const [refImages, setRefImages] = useState<UploadedImageItem[]>([]);
  const [refVideos, setRefVideos] = useState<UploadedClipItem[]>([]);
  const [refAudios, setRefAudios] = useState<UploadedClipItem[]>([]);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const firstFrameRef = useRef(firstFrame);
  firstFrameRef.current = firstFrame;
  const lastFrameRef = useRef(lastFrame);
  lastFrameRef.current = lastFrame;
  const refImagesRef = useRef(refImages);
  refImagesRef.current = refImages;
  const refVideosRef = useRef(refVideos);
  refVideosRef.current = refVideos;
  const refAudiosRef = useRef(refAudios);
  refAudiosRef.current = refAudios;

  const {
    active,
    error,
    locked: taskLocked,
    setError,
    submitting,
    submitTask,
    task,
  } = useMarketingGenerationTask({
    failedMessage: copy.failed,
    missingErrorMessage: copy.missing,
    pollingErrorMessage: copy.pollingError,
    storageKeyPrefix: storagePrefix,
    userId,
  });

  const promptPresetsRef = useRef(promptPresets);
  promptPresetsRef.current = promptPresets;
  const privateAvatarRef = useRef(privateAvatar);
  privateAvatarRef.current = privateAvatar;
  const referenceSlotsRef = useRef(referenceSlots);
  referenceSlotsRef.current = referenceSlots;
  const referenceOwner = useRef<string | undefined>(userId);

  const config = VIDEO_MODEL_REGISTRY[model];
  const hasPageUploadFlow = Boolean(privateAvatar) || Boolean(referenceUpload);
  const availableTabs: PublicVideoInputTab[] = hasPageUploadFlow
    ? ["text"]
    : resolvePublicVideoInputTabs(config);
  const effectiveMode: PublicVideoInputTab = availableTabs.includes(inputMode) ? inputMode : "text";
  const validAspectRatios = resolveVideoAspectRatiosForMode(config, effectiveMode);

  const maxRefImages = resolvePublicVideoMaxReferenceImages(config);
  const maxRefVideos = config.maxReferenceVideos ?? 0;
  const maxRefAudios = config.maxReferenceAudios ?? 0;
  const maxRefTotalSeconds = config.maxReferenceTotalSeconds;
  const minClipSeconds = config.minReferenceClipSeconds ?? 2;
  const maxClipSeconds = config.maxReferenceClipSeconds ?? 30;
  const promptMaxLength = config.promptMaxLength ?? 6000;

  const referenceRunnerCopy = componentCopy[locale].marketingToolRunner;
  const referenceCopy = referenceRunnerCopy.referenceUpload;
  const photosMode = Boolean(privateAvatar) && privateAvatarMode === "photos";
  const slotConfig: ReferenceUploadConfig | undefined = photosMode
    ? privateAvatar
    : referenceUpload;
  const referenceSlotCount = resolveVideoReferenceSlotCount(slotConfig, model);

  const capabilityMediaUploading =
    Boolean(firstFrame?.uploading) ||
    Boolean(lastFrame?.uploading) ||
    refImages.some((item) => item.uploading) ||
    refVideos.some((item) => item.uploading) ||
    refAudios.some((item) => item.uploading);
  const referenceUploading =
    referenceSlots.some((slot) => slot.uploading) || capabilityMediaUploading;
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
  const audioControl =
    Boolean(config.supportsAudio) && (showAudioToggle || generateAudio !== false);

  const uploadedRefImages = refImages
    .map((item) => item.url)
    .filter((url): url is string => Boolean(url));
  const uploadedRefVideos: VideoClipRef[] = refVideos
    .filter((item): item is UploadedClipItem & { url: string } => Boolean(item.url))
    .map((item) => ({ seconds: item.seconds, url: item.url }));
  const uploadedRefAudios: VideoClipRef[] = refAudios
    .filter((item): item is UploadedClipItem & { url: string } => Boolean(item.url))
    .map((item) => ({ seconds: item.seconds, url: item.url }));

  const capabilityBlock = hasPageUploadFlow
    ? null
    : resolveVideoCapabilitySubmitBlock({
        aspectRatio,
        audios: uploadedRefAudios,
        duration,
        firstFrameUrl: firstFrame?.url ?? null,
        generateAudio: audioControl ? audio : generateAudio,
        images: uploadedRefImages,
        lastFrameUrl: lastFrame?.url ?? null,
        mode: effectiveMode,
        model,
        prompt,
        resolution,
        uploading: capabilityMediaUploading,
        videos: uploadedRefVideos,
      });

  const credits = quoteVideoCredits({
    duration,
    modelId: model,
    resolution: config.supportedResolutions?.length
      ? (resolution ?? config.supportedResolutions[0])
      : undefined,
  }).finalCredits;
  const locked = taskLocked || Boolean(pending) || referenceUploading;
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
    if (validAspectRatios.length && !validAspectRatios.includes(aspectRatio)) {
      setAspectRatio(validAspectRatios.includes("16:9") ? "16:9" : validAspectRatios[0]);
    }
  }, [aspectRatio, validAspectRatios]);

  useEffect(() => {
    setPaywall(false);
    setPending(null);
    setConsent(false);
    if (!userId) return;
    const previousOwner = referenceOwner.current;
    referenceOwner.current = userId;
    if (previousOwner && previousOwner !== userId) {
      for (const slot of referenceSlotsRef.current) {
        revokeBlobIfNeeded(slot.previewUrl);
      }
      setReferenceSlots([]);
      revokeBlobIfNeeded(firstFrameRef.current?.previewUrl);
      revokeBlobIfNeeded(lastFrameRef.current?.previewUrl);
      for (const item of refImagesRef.current) revokeBlobIfNeeded(item.previewUrl);
      for (const item of refVideosRef.current) revokeBlobIfNeeded(item.previewUrl);
      for (const item of refAudiosRef.current) revokeBlobIfNeeded(item.previewUrl);
      setFirstFrame(null);
      setLastFrame(null);
      setRefImages([]);
      setRefVideos([]);
      setRefAudios([]);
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

  useEffect(
    () => () => {
      for (const slot of referenceSlotsRef.current) revokeBlobIfNeeded(slot.previewUrl);
      revokeBlobIfNeeded(firstFrameRef.current?.previewUrl);
      revokeBlobIfNeeded(lastFrameRef.current?.previewUrl);
      for (const item of refImagesRef.current) revokeBlobIfNeeded(item.previewUrl);
      for (const item of refVideosRef.current) revokeBlobIfNeeded(item.previewUrl);
      for (const item of refAudiosRef.current) revokeBlobIfNeeded(item.previewUrl);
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
    if (taskLocked) return;
    clearPendingRetry();
    revokeBlobIfNeeded(referenceSlotsRef.current[index]?.previewUrl);
    setReferenceSlot(index, () => createReferenceSlot());
  }

  function selectPrivateAvatarMode(nextMode: PrivateAvatarMode) {
    if (taskLocked || referenceUploading || nextMode === privateAvatarMode) return;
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
    if (taskLocked) return;
    clearPendingRetry();
    revokeBlobIfNeeded(referenceSlotsRef.current[index]?.previewUrl);
    const token = crypto.randomUUID();
    setReferenceSlot(index, () => ({
      ...createReferenceSlot(),
      uploading: false,
      uploadToken: token,
    }));
    const readResult = await readReferenceImageFile(file);
    if (referenceSlotsRef.current[index]?.uploadToken !== token) {
      if (!readResult.error) URL.revokeObjectURL(readResult.previewUrl);
      return;
    }
    if (readResult.error) {
      setReferenceSlot(index, (slot) =>
        slot.uploadToken === token
          ? { ...slot, error: referenceRunnerCopy.errors[readResult.error] }
          : slot,
      );
      return;
    }
    setReferenceSlot(index, (slot) =>
      slot.uploadToken === token
        ? {
            ...slot,
            error: null,
            file: readResult.file,
            fileName: readResult.fileName,
            previewUrl: readResult.previewUrl,
          }
        : slot,
    );
    if (userId) void uploadReference(index, readResult.file, token);
    else setAuthOpen(true);
  }

  function insertMentionIntoPrompt(token: string) {
    const textarea = promptTextareaRef.current;
    const selection =
      textarea &&
      typeof textarea.selectionStart === "number" &&
      typeof textarea.selectionEnd === "number"
        ? { end: textarea.selectionEnd, start: textarea.selectionStart }
        : null;
    const { nextCursor, nextPrompt } = insertPromptToken(prompt, token, selection);
    setPrompt(nextPrompt);
    if (textarea) {
      window.requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      });
    }
  }

  async function uploadFrame(slot: "first" | "last", file: File) {
    if (taskLocked) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    clearPendingRetry();
    const previewUrl = URL.createObjectURL(file);
    const prev = slot === "first" ? firstFrameRef.current : lastFrameRef.current;
    revokeBlobIfNeeded(prev?.previewUrl);
    const setFrame = slot === "first" ? setFirstFrame : setLastFrame;
    setFrame({ previewUrl, uploading: true, url: null });
    setError(null);
    try {
      const url = await uploadMarketingToolImage(file);
      setFrame((current) =>
        current?.previewUrl === previewUrl ? { ...current, uploading: false, url } : current,
      );
    } catch (uploadError) {
      revokeBlobIfNeeded(previewUrl);
      setFrame((current) => (current?.previewUrl === previewUrl ? null : current));
      setError(uploadError instanceof Error ? uploadError.message : copy.error);
    }
  }

  function removeFrame(slot: "first" | "last") {
    if (taskLocked) return;
    clearPendingRetry();
    if (slot === "first") {
      revokeBlobIfNeeded(firstFrameRef.current?.previewUrl);
      setFirstFrame(null);
      return;
    }
    revokeBlobIfNeeded(lastFrameRef.current?.previewUrl);
    setLastFrame(null);
  }

  function swapFrames() {
    if (taskLocked || firstFrame?.uploading || lastFrame?.uploading) return;
    clearPendingRetry();
    const first = firstFrameRef.current;
    const last = lastFrameRef.current;
    setFirstFrame(last);
    setLastFrame(first);
  }

  async function addRefImages(files: readonly File[]) {
    if (taskLocked || files.length === 0) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    clearPendingRetry();
    const available = maxRefImages - refImagesRef.current.length;
    const batch = files.slice(0, Math.max(0, available));
    if (batch.length === 0) return;
    setError(null);
    for (const file of batch) {
      const id = crypto.randomUUID();
      const previewUrl = URL.createObjectURL(file);
      setRefImages((current) => [
        ...current,
        { id, name: file.name, previewUrl, uploading: true, url: null },
      ]);
      try {
        const url = await uploadMarketingToolImage(file);
        setRefImages((current) =>
          current.map((item) => (item.id === id ? { ...item, uploading: false, url } : item)),
        );
      } catch (uploadError) {
        revokeBlobIfNeeded(previewUrl);
        setRefImages((current) => current.filter((item) => item.id !== id));
        setError(uploadError instanceof Error ? uploadError.message : copy.error);
      }
    }
  }

  async function addRefClips(files: readonly File[], kind: "video" | "audio") {
    if (taskLocked || files.length === 0) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    clearPendingRetry();
    const maxCount = kind === "video" ? maxRefVideos : maxRefAudios;
    const currentList = kind === "video" ? refVideosRef.current : refAudiosRef.current;
    const batch = files.slice(0, Math.max(0, maxCount - currentList.length));
    if (batch.length === 0) return;
    const setList = kind === "video" ? setRefVideos : setRefAudios;
    setError(null);

    for (const file of batch) {
      const id = crypto.randomUUID();
      const previewUrl = URL.createObjectURL(file);
      try {
        const seconds = await readClipSeconds(file);
        if (seconds < minClipSeconds || seconds > maxClipSeconds) {
          revokeBlobIfNeeded(previewUrl);
          throw new Error(mediaCopy.clipLengthInvalid);
        }
        setList((current) => [
          ...current,
          { id, name: file.name, previewUrl, seconds, uploading: true, url: null },
        ]);
        const url = await uploadMarketingReferenceMedia(file);
        setList((current) =>
          current.map((item) => (item.id === id ? { ...item, uploading: false, url } : item)),
        );
      } catch (uploadError) {
        revokeBlobIfNeeded(previewUrl);
        setList((current) => current.filter((item) => item.id !== id));
        setError(uploadError instanceof Error ? uploadError.message : copy.error);
      }
    }
  }

  function removeRefImage(id: string) {
    if (taskLocked) return;
    clearPendingRetry();
    revokeBlobIfNeeded(refImagesRef.current.find((item) => item.id === id)?.previewUrl);
    setRefImages((current) => current.filter((item) => item.id !== id));
  }

  function removeRefClip(id: string, kind: "video" | "audio") {
    if (taskLocked) return;
    clearPendingRetry();
    const list = kind === "video" ? refVideosRef.current : refAudiosRef.current;
    revokeBlobIfNeeded(list.find((item) => item.id === id)?.previewUrl);
    if (kind === "video") {
      setRefVideos((current) => current.filter((item) => item.id !== id));
    } else {
      setRefAudios((current) => current.filter((item) => item.id !== id));
    }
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
    clearPendingRetry();
    const clamped = clampVideoSelectionForModel(nextModel, {
      aspectRatio,
      duration,
      mode: effectiveMode,
      resolution,
    });
    setModel(nextModel);
    setInputMode(clamped.mode);
    setDuration(clamped.duration);
    setAspectRatio(clamped.aspectRatio);
    setResolution(clamped.resolution);

    // Trim page-level reference slots if switching to a model with fewer slots.
    const nextSlotCount = resolveVideoReferenceSlotCount(referenceUpload, nextModel);
    const dropped = referenceSlotsRef.current.slice(nextSlotCount);
    for (const slot of dropped) revokeBlobIfNeeded(slot.previewUrl);
    if (dropped.length > 0) setReferenceSlots(referenceSlotsRef.current.slice(0, nextSlotCount));

    // Trim capability reference images if switching to a model with a lower cap.
    const nextMaxImages = resolvePublicVideoMaxReferenceImages(VIDEO_MODEL_REGISTRY[nextModel]);
    if (refImagesRef.current.length > nextMaxImages && nextMaxImages > 0) {
      for (const droppedImg of refImagesRef.current.slice(nextMaxImages)) {
        revokeBlobIfNeeded(droppedImg.previewUrl);
      }
      setRefImages((current) => current.slice(0, nextMaxImages));
    }
  }

  async function generate() {
    if (taskLocked) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }

    if (!hasPageUploadFlow) {
      if (capabilityBlock) return;
      setPaywall(false);
      const body = marketingVideoGenerateSchema.parse(
        attributeToSlug
          ? {
              ...buildCapabilityVideoRequest({
                aspectRatio,
                audios: uploadedRefAudios,
                duration,
                firstFrameUrl: firstFrame?.url ?? null,
                generateAudio: audioControl ? audio : generateAudio,
                images: uploadedRefImages,
                lastFrameUrl: lastFrame?.url ?? null,
                mode: effectiveMode,
                model,
                prompt,
                resolution,
                uploading: false,
                videos: uploadedRefVideos,
              }),
              toolSlug: slug,
            }
          : buildCapabilityVideoRequest({
              aspectRatio,
              audios: uploadedRefAudios,
              duration,
              firstFrameUrl: firstFrame?.url ?? null,
              generateAudio: audioControl ? audio : generateAudio,
              images: uploadedRefImages,
              lastFrameUrl: lastFrame?.url ?? null,
              mode: effectiveMode,
              model,
              prompt,
              resolution,
              uploading: false,
              videos: uploadedRefVideos,
            }),
      );
      await submitTask(
        (headers) => unwrap(api.api["marketing-tools"].video.$post({ json: body }, { headers })),
        (generationError) => {
          const apiError = generationError instanceof ApiError ? generationError : null;
          const definitive =
            apiError !== null &&
            (DEFINITIVE_VIDEO_ERROR_CODES.has(apiError.code ?? "") || apiError.status === 400);
          const resolved = resolveMarketingVideoSubmissionError({
            code: apiError?.code,
            copy,
            definitive,
          });
          setPaywall(resolved.paywall);
          if (apiError?.code === "UNAUTHORIZED") setAuthOpen(true);
          return apiError?.message || resolved.message;
        },
      );
      return;
    }

    if (referenceUploading || !submitReady) return;
    setPaywall(false);
    const request = pending ?? {
      key: crypto.randomUUID(),
      body: buildMarketingVideoRequestBody({
        aspectRatio,
        duration,
        generateAudio: audioControl ? audio : generateAudio,
        model,
        prompt: prompt.trim(),
        referenceImages: referenceSlots.slice(0, referenceSlotCount).map((slot) => slot.url),
        resolution,
      }),
    };
    setPending(request);
    writeStorage(`${key}:pending`, JSON.stringify(request));

    if (privateAvatar && photosMode) {
      // Consent is not persisted with the pending request, so it is attached only at submit.
      const privateAvatarBody = buildPrivateAvatarRequestBody({
        aspectRatio: request.body.aspectRatio,
        consent,
        duration: request.body.duration,
        generateAudio: request.body.generateAudio,
        model: request.body.model,
        prompt: request.body.prompt,
        referenceImages: request.body.referenceImages ?? [],
        resolution: request.body.resolution,
        toolSlug: slug,
      });
      if (!privateAvatarBody) {
        setError(copy.rejected);
        setPending(null);
        removeStorage(`${key}:pending`);
        return;
      }
      await submitTask(
        (headers) => submitPrivateAvatarVideo(privateAvatarBody, headers),
        (generationError) => handleVideoSubmissionError(generationError, true),
        {
          idempotencyKey: request.key,
          onAccepted: () => {
            removeStorage(`${key}:pending`);
            setPending(null);
          },
        },
      );
      return;
    }

    await submitTask(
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
      (generationError) => handleVideoSubmissionError(generationError, false),
      {
        idempotencyKey: request.key,
        onAccepted: () => {
          removeStorage(`${key}:pending`);
          setPending(null);
        },
      },
    );
  }

  function handleVideoSubmissionError(generationError: unknown, isPrivateAvatarSubmit: boolean) {
    const apiError = generationError instanceof ApiError ? generationError : null;
    const reviewFailure =
      isPrivateAvatarSubmit && privateAvatar
        ? (resolvePrivateAvatarReviewFailure({
            code: apiError?.code,
            copy: privateAvatar,
            status: apiError?.status,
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
      (DEFINITIVE_VIDEO_ERROR_CODES.has(apiError.code ?? "") ||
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
    if (apiError?.code === "UNAUTHORIZED") setAuthOpen(true);
    return submissionError.message;
  }

  let buttonText: string = userId ? copy.generate : copy.login;
  if (pending) buttonText = copy.retry;
  if (submitting) {
    buttonText = privateAvatar && photosMode ? privateAvatar.reviewingLabel : copy.busy;
  }
  if (active) buttonText = copy.busy;

  const submitDisabled = hasPageUploadFlow
    ? isPending ||
      taskLocked ||
      !prompt.trim() ||
      (Boolean(userId) && (referenceUploading || !submitReady))
    : isPending || taskLocked || Boolean(capabilityBlock);

  const disabledHint = resolveVideoDisabledHint({
    capabilityBlock,
    hasPageUploadFlow,
    mediaCopy,
    prompt,
    referenceUploading,
    signedIn: Boolean(userId),
    submitReady,
  });

  const modeLabels = magi2Copy?.modes ?? mediaCopy.modes;
  const modeTabs: PublicModelGeneratorModeTabs | undefined =
    availableTabs.length > 1
      ? {
          disabled: locked,
          items: availableTabs.map((value) => ({ id: value, label: modeLabels[value] })),
          onChange: (value) => setInputMode(value as PublicVideoInputTab),
          testId: `${slug}-mode-tabs`,
          value: effectiveMode,
        }
      : undefined;

  const firstFrameSlot: PublicFrameSlotState = {
    previewUrl: firstFrame?.previewUrl ?? null,
    uploading: firstFrame?.uploading,
  };
  const lastFrameSlot: PublicFrameSlotState = {
    previewUrl: lastFrame?.previewUrl ?? null,
    uploading: lastFrame?.uploading,
  };
  const refImageItems: PublicReferenceImageItem[] = refImages.map((item, index) => ({
    id: item.id,
    mentionToken: `@image${index + 1}`,
    name: item.name,
    previewUrl: item.previewUrl,
    uploading: item.uploading,
  }));
  const refVideoItems: PublicReferenceClipItem[] = refVideos.map((item, index) => ({
    id: item.id,
    mentionToken: `@video${index + 1}`,
    name: item.name,
    previewUrl: item.previewUrl,
    seconds: item.seconds,
    uploading: item.uploading,
  }));
  const refAudioItems: PublicReferenceClipItem[] = refAudios.map((item, index) => ({
    id: item.id,
    mentionToken: `@audio${index + 1}`,
    name: item.name,
    previewUrl: item.previewUrl,
    seconds: item.seconds,
    uploading: item.uploading,
  }));

  const resolvedTitle = title ?? magi2Copy?.generatorTitle ?? config.name;
  const resolvedResolution = config.supportedResolutions?.length
    ? (resolution ?? config.supportedResolutions[0])
    : undefined;

  return (
    <PublicModelGeneratorShell
      authModalOpen={authOpen}
      busy={taskLocked}
      className={className}
      consoleLabel={generatorCopy.console}
      dataModel={model}
      disabledHint={disabledHint}
      error={error}
      formMode="form"
      isSignedIn={Boolean(session)}
      locale={locale}
      modeTabs={modeTabs}
      onAuthenticated={async () => {
        await refetch();
        setAuthOpen(false);
      }}
      onAuthOpenChange={setAuthOpen}
      onSubmit={generate}
      paywall={paywall}
      paywallPlansLabel={copy.plans}
      previewPanel={
        <MarketingVideoPreviewPanel
          active={active}
          activePreview={activePreview}
          aspectRatio={aspectRatio}
          busyLabel={copy.busy}
          configName={config.name}
          downloadLabel={copy.download}
          emptyLabel={copy.empty}
          previewStatusLabel={referenceRunnerCopy?.promptEvidence?.preview}
          readyStatusLabel={referenceRunnerCopy?.status?.ready}
          resolution={resolvedResolution}
          resultUrl={result?.url}
          submitting={submitting}
          succeededStatusLabel={referenceRunnerCopy?.status?.succeeded}
        />
      }
      statusMessage={active ? copy.busy : null}
      statusTestId={`${slug}-status`}
      submitBadge={
        <>
          <strong>{credits}</strong> {mediaCopy.creditsUnit}
        </>
      }
      submitDisabled={submitDisabled}
      submitLabel={buttonText}
      title={resolvedTitle}
    >
      {modelIds.length > 1 ? (
        <label className="mt-4 grid gap-1.5 text-xs" htmlFor={`${slug}-model`}>
          <span className="text-muted-foreground">{generatorCopy.model}</span>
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

      {privateAvatar ? (
        <MarketingVideoPrivateAvatarModeToggle
          config={privateAvatar}
          disabled={taskLocked || referenceUploading}
          mode={privateAvatarMode}
          onModeChange={selectPrivateAvatarMode}
        />
      ) : null}

      {!hasPageUploadFlow && effectiveMode === "image" ? (
        <PublicFramePairPicker
          copy={mediaCopy}
          disabled={locked}
          firstFrame={firstFrameSlot}
          firstFrameLabel={magi2Copy?.firstFrame ?? mediaCopy.firstFrame}
          lastFrame={lastFrameSlot}
          lastFrameLabel={magi2Copy?.lastFrame ?? mediaCopy.lastFrame}
          onFirstFrameFile={(file) => void uploadFrame("first", file)}
          onFirstFrameRemove={() => removeFrame("first")}
          onLastFrameFile={(file) => void uploadFrame("last", file)}
          onLastFrameRemove={() => removeFrame("last")}
          onSwap={swapFrames}
          testId={`${slug}-frames`}
        />
      ) : null}

      {!hasPageUploadFlow && effectiveMode === "reference" ? (
        <PublicReferenceMediaDock
          acceptAudio={maxRefAudios > 0 ? "audio/mpeg,audio/mp4,audio/wav,audio/ogg" : undefined}
          acceptImage="image/png,image/jpeg,image/webp"
          acceptVideo={maxRefVideos > 0 ? "video/mp4,video/webm,video/quicktime" : undefined}
          audios={refAudioItems}
          copy={mediaCopy}
          description={magi2Copy?.referenceNote ?? null}
          disabled={locked}
          images={refImageItems}
          inputIdPrefix={`${slug}-ref`}
          maxAudios={maxRefAudios}
          maxImages={maxRefImages}
          maxTotalSecondsPerType={maxRefTotalSeconds}
          maxVideos={maxRefVideos}
          onAddAudios={maxRefAudios > 0 ? (files) => void addRefClips(files, "audio") : undefined}
          onAddImages={maxRefImages > 0 ? (files) => void addRefImages(files) : undefined}
          onAddVideos={maxRefVideos > 0 ? (files) => void addRefClips(files, "video") : undefined}
          onInsertMention={insertMentionIntoPrompt}
          onRemoveAudio={maxRefAudios > 0 ? (id) => removeRefClip(id, "audio") : undefined}
          onRemoveImage={(id) => removeRefImage(id)}
          onRemoveVideo={maxRefVideos > 0 ? (id) => removeRefClip(id, "video") : undefined}
          testId={`${slug}-references`}
          videos={refVideoItems}
        />
      ) : null}

      {!privateAvatar && slotConfig && referenceSlotCount > 0 ? (
        <MarketingVideoReferenceSlots
          copy={{ ...referenceCopy, body: slotConfig.body, title: slotConfig.title }}
          disabled={locked}
          locale={locale}
          onFileChange={handleReferenceFileChange}
          onInsertMention={insertMentionIntoPrompt}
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
          locale={locale}
          onConsentChange={setConsent}
          onFileChange={handleReferenceFileChange}
          onInsertMention={insertMentionIntoPrompt}
          onRemoveSlot={removeReferenceSlot}
          referenceCopy={referenceCopy}
          removeAriaLabel={layerizeUploadCopy[locale].remove}
          reviewing={submitting}
          slotCount={referenceSlotCount}
          slots={referenceSlots}
          slug={slug}
        />
      ) : null}

      <label className="mt-4 grid gap-2 text-sm" htmlFor={`${slug}-prompt`}>
        <span className="font-medium">{magi2Copy?.prompt ?? copy.prompt}</span>
        <textarea
          className="public-tool-textarea min-h-28 w-full rounded-xl border border-input bg-background p-3.5 text-sm leading-6 disabled:opacity-60"
          disabled={locked}
          id={`${slug}-prompt`}
          maxLength={promptMaxLength}
          onChange={(event) => setPrompt(event.currentTarget.value)}
          placeholder={magi2Copy?.promptPlaceholder ?? copy.promptPlaceholder}
          ref={promptTextareaRef}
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

      <MarketingVideoSettingsFields
        aspectRatio={aspectRatio}
        duration={duration}
        durationLabel={magi2Copy?.duration ?? copy.duration}
        locked={locked}
        onAspectRatioChange={setAspectRatio}
        onDurationChange={setDuration}
        onResolutionChange={setResolution}
        ratioLabel={magi2Copy?.ratio ?? copy.ratio}
        resolution={resolvedResolution}
        resolutionLabel={magi2Copy?.resolution ?? generatorCopy.resolution}
        resolutions={config.supportedResolutions}
        secondsLabel={magi2Copy?.seconds ?? copy.seconds}
        slug={slug}
        supportedAspectRatios={validAspectRatios}
        supportedDurations={config.supportedDurations}
      />

      {audioControl ? (
        <div className="mt-3.5 flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2.5 text-sm">
          <span className="min-w-0" id={`${slug}-audio-label`}>
            <span className="font-medium text-xs">{magi2Copy?.audio ?? copy.audio}</span>
            {magi2Copy?.audioNote ? (
              <span className="mt-0.5 block text-[11px] text-muted-foreground leading-4">
                {magi2Copy.audioNote}
              </span>
            ) : null}
          </span>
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
    </PublicModelGeneratorShell>
  );
}

const DEFINITIVE_VIDEO_ERROR_CODES = new Set([
  "BAD_REQUEST",
  "INVALID_VIDEO_PARAMETERS",
  "UNAUTHORIZED",
  "INSUFFICIENT_CREDITS",
  "PAYMENT_REQUIRED",
  "SUBSCRIPTION_REQUIRED",
  "ACTIVE_GENERATION_LIMIT_REACHED",
  "GENERATION_CONTENT_BLOCKED",
]);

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

function revokeBlobIfNeeded(url: string | null | undefined) {
  if (url && isBlobUrl(url)) URL.revokeObjectURL(url);
}

function resolveVideoDisabledHint(input: {
  capabilityBlock: VideoCapabilityBlock;
  hasPageUploadFlow: boolean;
  mediaCopy: (typeof publicMediaUiCopy)[MarketingLocale];
  prompt: string;
  referenceUploading: boolean;
  signedIn: boolean;
  submitReady: boolean;
}): string | null {
  if (!input.hasPageUploadFlow) {
    if (input.capabilityBlock === "uploading") return input.mediaCopy.uploadingWait;
    if (input.capabilityBlock === "first-frame") return input.mediaCopy.needFirstFrame;
    if (input.capabilityBlock === "reference") return input.mediaCopy.needReference;
    if (input.capabilityBlock === "clip-length") return input.mediaCopy.clipLengthInvalid;
    if (input.capabilityBlock === "prompt") return input.mediaCopy.needPrompt;
    return null;
  }
  if (input.signedIn && input.referenceUploading) return input.mediaCopy.uploadingWait;
  if (input.signedIn && !input.submitReady) return input.mediaCopy.needRequiredPhotos;
  if (!input.prompt.trim()) return input.mediaCopy.needPrompt;
  return null;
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
