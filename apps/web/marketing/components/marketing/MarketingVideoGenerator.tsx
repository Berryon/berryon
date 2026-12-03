import {
  MAGI_2_MAX_REFERENCE_AUDIOS,
  MAGI_2_MAX_REFERENCE_IMAGES,
  MAGI_2_MAX_REFERENCE_VIDEOS,
  type Magi2Mode,
  magi2AspectRatios,
  marketingVideoGenerateSchema,
  quoteVideoCredits,
  VIDEO_MODEL_REGISTRY,
  type VideoAspectRatio,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { insertPromptToken } from "@/components/public/insert-prompt-token";
import type { PublicFrameSlotState } from "@/components/public/public-frame-pair-picker";
import { publicMediaUiCopy } from "@/components/public/public-media-copy";
import {
  type PublicModelGeneratorModeTabs,
  type PublicModelGeneratorPaywall,
  PublicModelGeneratorShell,
} from "@/components/public/public-model-generator-shell";
import type {
  PublicReferenceClipItem,
  PublicReferenceImageItem,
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
  type Magi2ControlsCopy,
  Magi2ReferenceControls,
  readClipSeconds,
} from "./Magi2ReferenceControls";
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
import {
  buildMagi2MarketingRequest,
  type Magi2Clip,
  magi2GeneratorCredits,
  magi2SubmitBlock,
} from "./magi-2-generator";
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

type RequestBody = VideoRequestBody;
type PendingRequest = { key: string; body: RequestBody };
type PromptPreset = MarketingVideoPromptPreset;
type Magi2FrameItem = { previewUrl: string; uploading: boolean; url: string | null };
type Magi2ImageItem = {
  id: string;
  name: string;
  previewUrl: string;
  uploading: boolean;
  url: string | null;
};
type Magi2ClipItem = {
  id: string;
  name: string;
  previewUrl: string;
  seconds: number;
  uploading: boolean;
  url: string | null;
};

const MAGI_2_MODES: readonly Magi2Mode[] = ["text", "image", "reference"];

export type MarketingVideoGeneratorProps = {
  initialAspectRatio?: VideoAspectRatio;
  initialDuration?: number;
  initialPrompt?: string;
  initialResolution?: VideoResolution;
  className?: string;
  generateAudio?: boolean;
  /** Shows the native-audio switch for models that support it. Off leaves the historical prop. */
  showAudioToggle?: boolean;
  locale: MarketingLocale;
  /** Enables MAGI-2 multi-modal (text / first-last frame / reference media) controls. */
  magi2Copy?: Magi2ControlsCopy;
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
  const { data: session, isPending, refetch } = useSession();
  const userId = session?.user.id;
  const storagePrefix = `berryon:${slug}`;
  const key = `${storagePrefix}:${userId ?? "guest"}`;
  const fallbackModel = modelIds[0] ?? "seedance-2.5";
  const isMagi2 = Boolean(magi2Copy) && fallbackModel === "magi-2";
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
        : isMagi2
          ? 5
          : initialConfig.supportedDurations[0]),
  );
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>(
    initialSelection?.aspectRatio ??
      (initialAspectRatio && initialConfig.supportedAspectRatios.includes(initialAspectRatio)
        ? initialAspectRatio
        : isMagi2
          ? "16:9"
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

  // MAGI-2 multi-modal parameter state (pure UI inputs fed into the same task engine).
  const [magi2Mode, setMagi2Mode] = useState<Magi2Mode>("text");
  const [magi2FirstFrame, setMagi2FirstFrame] = useState<Magi2FrameItem | null>(null);
  const [magi2LastFrame, setMagi2LastFrame] = useState<Magi2FrameItem | null>(null);
  const [magi2Images, setMagi2Images] = useState<Magi2ImageItem[]>([]);
  const [magi2Videos, setMagi2Videos] = useState<Magi2ClipItem[]>([]);
  const [magi2Audios, setMagi2Audios] = useState<Magi2ClipItem[]>([]);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const magi2FirstFrameRef = useRef(magi2FirstFrame);
  magi2FirstFrameRef.current = magi2FirstFrame;
  const magi2LastFrameRef = useRef(magi2LastFrame);
  magi2LastFrameRef.current = magi2LastFrame;
  const magi2ImagesRef = useRef(magi2Images);
  magi2ImagesRef.current = magi2Images;
  const magi2VideosRef = useRef(magi2Videos);
  magi2VideosRef.current = magi2Videos;
  const magi2AudiosRef = useRef(magi2Audios);
  magi2AudiosRef.current = magi2Audios;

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
  const referenceRunnerCopy = componentCopy[locale].marketingToolRunner;
  const referenceCopy = referenceRunnerCopy.referenceUpload;
  const photosMode = Boolean(privateAvatar) && privateAvatarMode === "photos";
  const slotConfig: ReferenceUploadConfig | undefined = photosMode
    ? privateAvatar
    : referenceUpload;
  const referenceSlotCount = resolveVideoReferenceSlotCount(slotConfig, model);
  const magi2Uploading =
    Boolean(magi2FirstFrame?.uploading) ||
    Boolean(magi2LastFrame?.uploading) ||
    magi2Images.some((item) => item.uploading) ||
    magi2Videos.some((item) => item.uploading) ||
    magi2Audios.some((item) => item.uploading);
  const referenceUploading = referenceSlots.some((slot) => slot.uploading) || magi2Uploading;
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

  const magi2UploadedImages = magi2Images
    .map((item) => item.url)
    .filter((url): url is string => Boolean(url));
  const magi2UploadedVideos: Magi2Clip[] = magi2Videos
    .filter((item): item is Magi2ClipItem & { url: string } => Boolean(item.url))
    .map((item) => ({ seconds: item.seconds, url: item.url }));
  const magi2UploadedAudios: Magi2Clip[] = magi2Audios
    .filter((item): item is Magi2ClipItem & { url: string } => Boolean(item.url))
    .map((item) => ({ seconds: item.seconds, url: item.url }));

  const magi2Ratios = isMagi2 ? magi2AspectRatios(magi2Mode) : [];
  const magi2Block = isMagi2
    ? magi2SubmitBlock({
        prompt,
        mode: magi2Mode,
        duration,
        aspectRatio,
        generateAudio: audio,
        firstFrameUrl: magi2FirstFrame?.url ?? null,
        lastFrameUrl: magi2LastFrame?.url ?? null,
        images: magi2UploadedImages,
        videos: magi2UploadedVideos,
        audios: magi2UploadedAudios,
        uploading: magi2Uploading,
      })
    : null;
  const mediaCopy = publicMediaUiCopy[locale];

  const credits = isMagi2
    ? magi2GeneratorCredits(duration)
    : quoteVideoCredits({ modelId: model, duration, resolution }).finalCredits;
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
    if (isMagi2 && magi2Ratios.length && !magi2Ratios.includes(aspectRatio)) {
      setAspectRatio(magi2Ratios[0]);
    }
  }, [aspectRatio, isMagi2, magi2Ratios]);

  useEffect(() => {
    setPaywall(false);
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
    if (isMagi2) return;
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
  }, [isMagi2, key, userId]);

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
      for (const slot of referenceSlotsRef.current) {
        if (slot.previewUrl && isBlobUrl(slot.previewUrl)) URL.revokeObjectURL(slot.previewUrl);
      }
      revokeBlobIfNeeded(magi2FirstFrameRef.current?.previewUrl);
      revokeBlobIfNeeded(magi2LastFrameRef.current?.previewUrl);
      for (const item of magi2ImagesRef.current) revokeBlobIfNeeded(item.previewUrl);
      for (const item of magi2VideosRef.current) revokeBlobIfNeeded(item.previewUrl);
      for (const item of magi2AudiosRef.current) revokeBlobIfNeeded(item.previewUrl);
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
    const slot = referenceSlotsRef.current[index];
    if (slot?.previewUrl && isBlobUrl(slot.previewUrl)) URL.revokeObjectURL(slot.previewUrl);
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

  async function uploadMagi2Frame(slot: "first" | "last", file: File) {
    if (taskLocked) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    const prev = slot === "first" ? magi2FirstFrameRef.current : magi2LastFrameRef.current;
    revokeBlobIfNeeded(prev?.previewUrl);
    const setFrame = slot === "first" ? setMagi2FirstFrame : setMagi2LastFrame;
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

  function removeMagi2Frame(slot: "first" | "last") {
    if (taskLocked) return;
    if (slot === "first") {
      revokeBlobIfNeeded(magi2FirstFrameRef.current?.previewUrl);
      setMagi2FirstFrame(null);
      return;
    }
    revokeBlobIfNeeded(magi2LastFrameRef.current?.previewUrl);
    setMagi2LastFrame(null);
  }

  function swapMagi2Frames() {
    if (taskLocked || magi2FirstFrame?.uploading || magi2LastFrame?.uploading) return;
    const first = magi2FirstFrameRef.current;
    const last = magi2LastFrameRef.current;
    setMagi2FirstFrame(last);
    setMagi2LastFrame(first);
  }

  async function addMagi2Images(files: readonly File[]) {
    if (taskLocked || files.length === 0) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    const available = MAGI_2_MAX_REFERENCE_IMAGES - magi2ImagesRef.current.length;
    const batch = files.slice(0, Math.max(0, available));
    if (batch.length === 0) return;
    setError(null);
    for (const file of batch) {
      const id = crypto.randomUUID();
      const previewUrl = URL.createObjectURL(file);
      setMagi2Images((current) => [
        ...current,
        { id, name: file.name, previewUrl, uploading: true, url: null },
      ]);
      try {
        const url = await uploadMarketingToolImage(file);
        setMagi2Images((current) =>
          current.map((item) => (item.id === id ? { ...item, uploading: false, url } : item)),
        );
      } catch (uploadError) {
        revokeBlobIfNeeded(previewUrl);
        setMagi2Images((current) => current.filter((item) => item.id !== id));
        setError(uploadError instanceof Error ? uploadError.message : copy.error);
      }
    }
  }

  async function addMagi2Clips(files: readonly File[], kind: "video" | "audio") {
    if (taskLocked || files.length === 0) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    const maxCount = kind === "video" ? MAGI_2_MAX_REFERENCE_VIDEOS : MAGI_2_MAX_REFERENCE_AUDIOS;
    const currentList = kind === "video" ? magi2VideosRef.current : magi2AudiosRef.current;
    const batch = files.slice(0, Math.max(0, maxCount - currentList.length));
    if (batch.length === 0) return;
    const setList = kind === "video" ? setMagi2Videos : setMagi2Audios;
    setError(null);

    for (const file of batch) {
      const id = crypto.randomUUID();
      const previewUrl = URL.createObjectURL(file);
      try {
        const seconds = await readClipSeconds(file);
        if (seconds < 2 || seconds > 30) {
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

  function removeMagi2Image(id: string) {
    if (taskLocked) return;
    const target = magi2ImagesRef.current.find((item) => item.id === id);
    revokeBlobIfNeeded(target?.previewUrl);
    setMagi2Images((current) => current.filter((item) => item.id !== id));
  }

  function removeMagi2Clip(id: string, kind: "video" | "audio") {
    if (taskLocked) return;
    const list = kind === "video" ? magi2VideosRef.current : magi2AudiosRef.current;
    const target = list.find((item) => item.id === id);
    revokeBlobIfNeeded(target?.previewUrl);
    if (kind === "video") {
      setMagi2Videos((current) => current.filter((item) => item.id !== id));
    } else {
      setMagi2Audios((current) => current.filter((item) => item.id !== id));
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
    if (taskLocked) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    if (isMagi2) {
      if (magi2Block) return;
      setPaywall(false);
      const body = marketingVideoGenerateSchema.parse(
        buildMagi2MarketingRequest({
          prompt,
          mode: magi2Mode,
          duration,
          aspectRatio,
          generateAudio: audio,
          firstFrameUrl: magi2FirstFrame?.url ?? null,
          lastFrameUrl: magi2LastFrame?.url ?? null,
          images: magi2UploadedImages,
          videos: magi2UploadedVideos,
          audios: magi2UploadedAudios,
          uploading: false,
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

  const submitDisabled = isMagi2
    ? isPending || taskLocked || Boolean(magi2Block)
    : isPending ||
      taskLocked ||
      !prompt.trim() ||
      (Boolean(userId) && (referenceUploading || !submitReady));

  const disabledHint = resolveVideoDisabledHint({
    isMagi2,
    magi2Block,
    mediaCopy,
    prompt,
    referenceUploading,
    signedIn: Boolean(userId),
    submitReady,
  });

  const modeTabs: PublicModelGeneratorModeTabs | undefined =
    isMagi2 && magi2Copy
      ? {
          disabled: locked,
          items: MAGI_2_MODES.map((value) => ({ id: value, label: magi2Copy.modes[value] })),
          onChange: (value) => setMagi2Mode(value as Magi2Mode),
          testId: "magi-2-mode-tabs",
          value: magi2Mode,
        }
      : undefined;

  const magi2FirstSlot: PublicFrameSlotState = {
    previewUrl: magi2FirstFrame?.previewUrl ?? null,
    uploading: magi2FirstFrame?.uploading,
  };
  const magi2LastSlot: PublicFrameSlotState = {
    previewUrl: magi2LastFrame?.previewUrl ?? null,
    uploading: magi2LastFrame?.uploading,
  };
  const magi2ImageItems: PublicReferenceImageItem[] = magi2Images.map((item, index) => ({
    id: item.id,
    mentionToken: `@image${index + 1}`,
    name: item.name,
    previewUrl: item.previewUrl,
    uploading: item.uploading,
  }));
  const magi2VideoItems: PublicReferenceClipItem[] = magi2Videos.map((item, index) => ({
    id: item.id,
    mentionToken: `@video${index + 1}`,
    name: item.name,
    previewUrl: item.previewUrl,
    seconds: item.seconds,
    uploading: item.uploading,
  }));
  const magi2AudioItems: PublicReferenceClipItem[] = magi2Audios.map((item, index) => ({
    id: item.id,
    mentionToken: `@audio${index + 1}`,
    name: item.name,
    previewUrl: item.previewUrl,
    seconds: item.seconds,
    uploading: item.uploading,
  }));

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
          busyLabel={copy.busy}
          configName={config.name}
          downloadLabel={copy.download}
          emptyLabel={copy.empty}
          resolution={isMagi2 ? "1080p" : resolution}
          resultUrl={result?.url}
          submitting={submitting}
        />
      }
      statusMessage={active ? copy.busy : null}
      statusTestId={isMagi2 ? "magi-2-status" : `${slug}-status`}
      submitBadge={userId ? `${credits} ${mediaCopy.creditsUnit}` : null}
      submitDisabled={submitDisabled}
      submitLabel={buttonText}
      title={title ?? (isMagi2 ? magi2Copy?.generatorTitle : undefined) ?? config.name}
    >
      {isMagi2 && magi2Copy ? (
        <Magi2ReferenceControls
          aspectRatio={aspectRatio}
          audios={magi2AudioItems}
          copy={magi2Copy}
          credits={credits}
          creditsLabel={generatorCopy.credits}
          duration={duration}
          firstFrame={magi2FirstSlot}
          generateAudio={audio}
          images={magi2ImageItems}
          lastFrame={magi2LastSlot}
          locked={locked}
          mediaCopy={mediaCopy}
          mode={magi2Mode}
          onAddAudios={(files) => void addMagi2Clips(files, "audio")}
          onAddImages={(files) => void addMagi2Images(files)}
          onAddVideos={(files) => void addMagi2Clips(files, "video")}
          onAspectRatioChange={setAspectRatio}
          onDurationChange={setDuration}
          onFirstFrameFile={(file) => void uploadMagi2Frame("first", file)}
          onFirstFrameRemove={() => removeMagi2Frame("first")}
          onGenerateAudioChange={setAudio}
          onInsertMention={insertMentionIntoPrompt}
          onLastFrameFile={(file) => void uploadMagi2Frame("last", file)}
          onLastFrameRemove={() => removeMagi2Frame("last")}
          onPromptChange={setPrompt}
          onRemoveAudio={(id) => removeMagi2Clip(id, "audio")}
          onRemoveImage={(id) => removeMagi2Image(id)}
          onRemoveVideo={(id) => removeMagi2Clip(id, "video")}
          onSwapFrames={swapMagi2Frames}
          prompt={prompt}
          promptTextareaRef={promptTextareaRef}
          ratios={magi2Ratios}
          videos={magi2VideoItems}
        />
      ) : (
        <>
          {privateAvatar ? (
            <MarketingVideoPrivateAvatarModeToggle
              config={privateAvatar}
              disabled={taskLocked || referenceUploading}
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
            <span className="font-medium">{copy.prompt}</span>
            <textarea
              className="public-tool-textarea w-full rounded-xl border border-input bg-background p-3.5 text-sm leading-6 disabled:opacity-60"
              disabled={locked}
              id={`${slug}-prompt`}
              maxLength={6000}
              onChange={(event) => setPrompt(event.currentTarget.value)}
              placeholder={copy.promptPlaceholder}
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
        </>
      )}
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
  isMagi2: boolean;
  magi2Block: string | null;
  mediaCopy: (typeof publicMediaUiCopy)[MarketingLocale];
  prompt: string;
  referenceUploading: boolean;
  signedIn: boolean;
  submitReady: boolean;
}): string | null {
  if (input.isMagi2) {
    if (input.magi2Block === "uploading") return input.mediaCopy.uploadingWait;
    if (input.magi2Block === "first-frame") return input.mediaCopy.needFirstFrame;
    if (input.magi2Block === "reference") return input.mediaCopy.needReference;
    if (input.magi2Block === "clip-length") return input.mediaCopy.clipLengthInvalid;
    if (input.magi2Block === "prompt") return input.mediaCopy.needPrompt;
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
