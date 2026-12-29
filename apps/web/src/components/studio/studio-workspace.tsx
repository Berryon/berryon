import { ArrowRight, SpinnerGap } from "@phosphor-icons/react";
import {
  type AspectRatio,
  getDefaultGptImage2Dimensions,
  type MarketingToolHistory as HistoryInput,
  type ImageBackground,
  type ImageQuality,
  type ImageSize,
  klingLongImageReferenceIssue,
  type MidjourneyOptions,
  quoteUpscaleMicroUsd,
  type VideoAspectRatio,
  type VideoResolution,
} from "@repo/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  type ComponentType,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ApiError, quietApi, unwrap } from "@/lib/api";
import { explainAiNeed, offerAiSource } from "@/lib/api-keys";
import {
  accountRequest,
  getCurrentUserId,
  useConfirmedUserId,
  useSession,
} from "@/lib/auth-client";
import { useBillingEnabled } from "@/lib/billing-display";
import { isDesktopCloud } from "@/lib/desktop-account";
import { downloadFile, downloadFilesAsZip } from "@/lib/download-utils";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { refreshWebPricingTariffs, useQuoteRuntime } from "@/lib/pricing-tariffs-client";
import { getDocumentLanguage } from "@/lib/public-locale";
import { queryClient } from "@/lib/query-client";
import { getNodeFlowRoute, ROUTES } from "@/lib/routes";
import { useAvailableVideoModels } from "@/lib/video-model-catalog";
import { ACTIVE_TASK_STATUSES, getTaskMarketingToolMetadata } from "@/site/lib/marketing-tools-api";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { StudioAgentDock } from "./studio-agent-dock";
import {
  getStudioHistoryPage,
  getStudioTaskPrompt,
  isReusableBerryonMediaUrl,
  type StudioCanvasTarget,
  type StudioMediaFact,
  type StudioTask,
} from "./studio-api";
import {
  StudioComposerDock,
  type StudioReferenceItem,
  type StudioReferenceMediaItem,
} from "./studio-composer-dock";
import { StudioDetailDialog } from "./studio-detail-dialog";
import { clearStudioDraft, readStudioDraft, saveStudioDraft } from "./studio-draft";
import { StudioEmptyState } from "./studio-empty-state";
import { studioExtension } from "./studio-extension";
import { StudioGenerationCard } from "./studio-generation-card";
import {
  buildStudioHistoryImageMeta,
  extractStudioGeneratedImages,
  type StudioGeneratedImageItem,
} from "./studio-image-picker";
import { resolveStudioKeyNotice, useStudioKeyAccess } from "./studio-key-access";
import {
  clipsFitStudioModelBudget,
  createStudioSubmissionTracker,
  DEFAULT_LONG_IMAGE_OPTIONS,
  DEFAULT_MIDJOURNEY_OPTIONS,
  getStudioDefaults,
  getStudioImageModel,
  getStudioVideoModel,
  listStudioImageModels,
  listStudioVideoModels,
  readStudioQuoteChangedError,
  resolveDefaultVideoComposerMode,
  resolveMaxImageCount,
  resolveNormalizedStudioComposition,
  resolveStudioDateBucket,
  resolveStudioImageMaxReferenceImages,
  resolveStudioModelDisplayName,
  resolveStudioVideoRatios,
  type StudioComposerMode,
  type StudioDateBucket,
  type StudioGalleryFilter,
  type StudioLocale,
  type StudioLongImageState,
  type StudioMediaKind,
  type StudioRequoteState,
  type StudioStarter,
  type StudioVideoComposerMode,
  sanitizeMidjourneyOptions,
} from "./studio-models";
import {
  computeActiveComposerFailedMedia,
  computeActiveComposerUploading,
  formatImageReferenceReconcileNotice,
  reconcileImageReferencesForModel,
  reconcileVideoClipsForModel,
} from "./studio-reference-reconcile";
import {
  getStudioRemixKind,
  keepUploadedReferences,
  resolveStudioRemix,
  type StudioComposerState,
} from "./studio-remix";
import { StudioSearchField } from "./studio-search-field";
import { resolveStudioOriginTitle } from "./studio-source";
import { StudioTabs } from "./studio-tabs";
import {
  createStudioUploadScheduler,
  ensureMarketingUploadUrl,
  isAbortUploadError,
  probeImageUrlDimensions,
  probeLocalImageMetadata,
  probeLocalMediaDurationSeconds,
  uploadStudioImageQuiet,
  uploadStudioReferenceMediaQuiet,
} from "./studio-upload-helper";
import { useStudioAgentComposer } from "./use-studio-agent-composer";
import "./studio-styles.css";

const FILTER_OPTIONS: readonly {
  id: StudioGalleryFilter;
  labelEn: string;
  labelZh: string;
}[] = [
  { id: "all", labelEn: "All work", labelZh: "全部作品" },
  { id: "video", labelEn: "Videos", labelZh: "视频" },
  { id: "image", labelEn: "Images", labelZh: "图片" },
];

const DATE_LABELS: Record<StudioDateBucket, { en: string; "zh-CN": string }> = {
  today: { en: "Today", "zh-CN": "今天" },
  yesterday: { en: "Yesterday", "zh-CN": "昨天" },
  earlier: { en: "Earlier", "zh-CN": "更早" },
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

function focusStudioCard(taskId: string) {
  const card = `[data-studio-task="${CSS.escape(taskId)}"]`;
  document
    .querySelector<HTMLElement>(`${card} [data-studio-card-open], ${card} [data-studio-card-remix]`)
    ?.focus({ preventScroll: true });
}

function revokeIfBlob(url: string | undefined) {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
}

function fileExtensionForUrl(url: string, mediaType: string): string {
  const ext = new URL(url, window.location.origin).pathname.split(".").at(-1);
  if (ext && /^(png|jpe?g|webp|avif|mp4|webm)$/i.test(ext)) return ext;
  return mediaType === "video" ? "mp4" : "png";
}

const TemplateDialog = studioExtension?.TemplateDialog;

export interface StudioWelcomeProps {
  locale: StudioLocale;
  onApplyStarter: (starter: StudioStarter) => void;
}

interface StudioWorkspaceProps {
  Welcome: ComponentType<StudioWelcomeProps>;
  intro?: ReactNode;
  modes?: readonly StudioComposerMode[];
  onActiveTaskCountChange?: (count: number) => void;
}

const DEFAULT_MODES: readonly StudioComposerMode[] = ["video", "image", "agent"];

export function StudioWorkspace({
  Welcome,
  intro,
  modes = DEFAULT_MODES,
  onActiveTaskCountChange,
}: StudioWorkspaceProps) {
  const { data: session, isPending: isSessionPending } = useSession();
  const { i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const openRecharge = useRechargeStore((state) => state.open);
  const availableVideoModels = useAvailableVideoModels();
  const quoteRuntime = useQuoteRuntime();
  const billingEnabled = useBillingEnabled();

  useEffect(() => {
    void i18n.loadNamespaces(["canvas"]);
  }, [i18n]);

  const videoModels = useMemo(() => {
    void availableVideoModels;
    return listStudioVideoModels(quoteRuntime.tariffs);
  }, [availableVideoModels, quoteRuntime.tariffs]);

  const imageModels = useMemo(
    () => listStudioImageModels(quoteRuntime.tariffs),
    [quoteRuntime.tariffs],
  );

  const locale: StudioLocale =
    getDocumentLanguage(ROUTES.HOME, i18n.resolvedLanguage ?? "en") === "zh-CN" ? "zh-CN" : "en";
  const isZh = locale === "zh-CN";
  const userId = session?.user.id;
  const confirmedUserId = useConfirmedUserId();
  const isAuthenticated = Boolean(userId);
  const latestUserIdRef = useRef(userId);
  latestUserIdRef.current = userId;
  const mountedRef = useRef(true);
  const accountOwnerRef = useRef<string | undefined>(userId);
  const accountAbortRef = useRef<AbortController | null>(null);
  const preparedUploadCacheRef = useRef<Map<string, string>>(new Map());
  const probedDimensionsRef = useRef<Map<string, { width: number; height: number }>>(new Map());
  if (accountOwnerRef.current !== userId) {
    accountAbortRef.current?.abort();
    accountAbortRef.current = userId ? new AbortController() : null;
    accountOwnerRef.current = userId;
    preparedUploadCacheRef.current.clear();
    probedDimensionsRef.current.clear();
  } else if (userId && (!accountAbortRef.current || accountAbortRef.current.signal.aborted)) {
    accountAbortRef.current = new AbortController();
  }

  const getStudioOwnerSignal = useCallback((ownerId: string): AbortSignal => {
    if (
      !accountAbortRef.current ||
      accountAbortRef.current.signal.aborted ||
      accountOwnerRef.current !== ownerId
    ) {
      if (accountOwnerRef.current !== ownerId) {
        accountAbortRef.current?.abort();
      }
      accountAbortRef.current = new AbortController();
      accountOwnerRef.current = ownerId;
    }
    return accountAbortRef.current.signal;
  }, []);

  const isStudioOwnerLive = useCallback(
    (expectedOwner: string, storeUserAtStart: string | undefined, signal: AbortSignal): boolean => {
      if (!mountedRef.current || signal.aborted) return false;
      if (latestUserIdRef.current !== expectedOwner) return false;
      const currentStoreOwner = getCurrentUserId() ?? storeUserAtStart;
      return currentStoreOwner === expectedOwner;
    },
    [],
  );

  const resolveStudioAccountRequest = useCallback(
    (
      expectedOwner: string | undefined,
      storeUserAtStart: string | undefined,
      signal: AbortSignal,
    ) => {
      if (!expectedOwner || !isStudioOwnerLive(expectedOwner, storeUserAtStart, signal)) {
        throw new ApiError(
          "Account changed before request dispatch",
          "UNAUTHORIZED",
          undefined,
          401,
        );
      }
      return accountRequest(expectedOwner, signal);
    },
    [isStudioOwnerLive],
  );

  const initialDraft = useMemo(() => readStudioDraft(), []);
  const [initialDefaults] = useState(() => getStudioDefaults());
  const composerTouchedRef = useRef(initialDraft !== null);
  const [kind, setKind] = useState<StudioMediaKind>(initialDraft?.kind ?? initialDefaults.kind);
  const [agentMode, setAgentMode] = useState(false);
  const [prompt, setPrompt] = useState(initialDraft?.prompt ?? "");
  const [videoModelId, setVideoModelId] = useState<string>(
    initialDraft?.videoModelId ?? initialDefaults.videoModelId,
  );
  const [imageModelId, setImageModelId] = useState<string>(
    initialDraft?.imageModelId ?? initialDefaults.imageModelId,
  );

  const activeVideoAvailable = useMemo(
    () => videoModels.some((m) => m.id === videoModelId),
    [videoModels, videoModelId],
  );
  const activeImageAvailable = useMemo(
    () => imageModels.some((m) => m.id === imageModelId),
    [imageModels, imageModelId],
  );

  const videoModel = useMemo(
    () => getStudioVideoModel(videoModelId, videoModels),
    [videoModelId, videoModels],
  );
  const imageModel = useMemo(
    () => getStudioImageModel(imageModelId, imageModels),
    [imageModelId, imageModels],
  );

  const [videoComposerMode, setVideoComposerMode] = useState<StudioVideoComposerMode>(() => {
    if (initialDraft?.videoComposerMode === "frames" && videoModel.supportsFramesMode) {
      return "frames";
    }
    if (initialDraft?.videoComposerMode === "reference" && videoModel.supportsReferenceMode) {
      return "reference";
    }
    return resolveDefaultVideoComposerMode(videoModel);
  });

  const [videoAspectRatio, setVideoAspectRatio] = useState<VideoAspectRatio>(() =>
    initialDraft && videoModel.ratios.includes(initialDraft.videoAspectRatio)
      ? initialDraft.videoAspectRatio
      : videoModel.defaultRatio,
  );
  const [videoDuration, setVideoDuration] = useState<number>(() =>
    initialDraft && videoModel.durations.includes(initialDraft.videoDuration)
      ? initialDraft.videoDuration
      : videoModel.defaultDuration,
  );
  const [videoResolution, setVideoResolution] = useState<VideoResolution | undefined>(() =>
    initialDraft?.videoResolution && videoModel.resolutions.includes(initialDraft.videoResolution)
      ? initialDraft.videoResolution
      : videoModel.defaultResolution,
  );
  const [videoAudio, setVideoAudio] = useState<boolean>(initialDraft?.videoAudio ?? true);

  const [imageAspectRatio, setImageAspectRatio] = useState<AspectRatio>(() =>
    initialDraft && imageModel.ratios.includes(initialDraft.imageAspectRatio)
      ? initialDraft.imageAspectRatio
      : imageModel.defaultRatio,
  );
  const [imageSize, setImageSize] = useState<ImageSize>(() =>
    initialDraft && imageModel.sizes.includes(initialDraft.imageSize)
      ? initialDraft.imageSize
      : imageModel.defaultSize,
  );
  const [imageQuality, setImageQuality] = useState<ImageQuality>(() =>
    initialDraft && imageModel.qualities.includes(initialDraft.imageQuality)
      ? initialDraft.imageQuality
      : imageModel.defaultQuality,
  );
  const [imageCount, setImageCount] = useState<number>(() => {
    const maxCount = resolveMaxImageCount(
      imageModel,
      initialDraft && imageModel.sizes.includes(initialDraft.imageSize)
        ? initialDraft.imageSize
        : imageModel.defaultSize,
    );
    const raw = initialDraft?.imageCount ?? 1;
    return Math.max(1, Math.min(maxCount, raw));
  });
  const [imageBackground, setImageBackground] = useState<ImageBackground>(
    initialDraft?.imageBackground ?? "auto",
  );
  const [imageWidth, setImageWidth] = useState<number | undefined>(() => {
    if (initialDraft?.imageWidth) return initialDraft.imageWidth;
    if (imageModel.supportsCustomDimensions && imageAspectRatio !== "auto") {
      return getDefaultGptImage2Dimensions(imageAspectRatio)?.width;
    }
    return undefined;
  });
  const [imageHeight, setImageHeight] = useState<number | undefined>(() => {
    if (initialDraft?.imageHeight) return initialDraft.imageHeight;
    if (imageModel.supportsCustomDimensions && imageAspectRatio !== "auto") {
      return getDefaultGptImage2Dimensions(imageAspectRatio)?.height;
    }
    return undefined;
  });
  const [midjourneyOptions, setMidjourneyOptions] = useState<MidjourneyOptions>(() =>
    sanitizeMidjourneyOptions(
      imageModel,
      initialDraft?.midjourneyOptions ?? DEFAULT_MIDJOURNEY_OPTIONS,
    ),
  );
  const [longImageOptions, setLongImageOptions] = useState<StudioLongImageState>(
    initialDraft?.longImageOptions ?? DEFAULT_LONG_IMAGE_OPTIONS,
  );

  const [startFrame, setStartFrame] = useState<StudioReferenceItem | null>(null);
  const [endFrame, setEndFrame] = useState<StudioReferenceItem | null>(null);
  const [videoReferenceImages, setVideoReferenceImages] = useState<StudioReferenceItem[]>([]);
  const [imageReferenceImages, setImageReferenceImages] = useState<StudioReferenceItem[]>([]);
  const [referenceVideos, setReferenceVideos] = useState<StudioReferenceMediaItem[]>([]);
  const [referenceAudios, setReferenceAudios] = useState<StudioReferenceMediaItem[]>([]);
  const [requoteState, setRequoteState] = useState<StudioRequoteState | null>(null);

  const [filter, setFilter] = useState<StudioGalleryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDetail, setSelectedDetail] = useState<{ taskId: string; index: number } | null>(
    null,
  );
  const [pendingDeleteTaskId, setPendingDeleteTaskId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyTaskIds, setBusyTaskIds] = useState<ReadonlySet<string>>(() => new Set());
  const [showAuthGate, setShowAuthGate] = useState(false);
  const [templateTask, setTemplateTask] = useState<StudioTask | null>(null);
  const [templateOpened, setTemplateOpened] = useState(false);

  const submissionTrackerRef = useRef(createStudioSubmissionTracker());
  const submittingRef = useRef(false);
  const busyTasksRef = useRef<Set<string>>(new Set());
  const startFrameTokenRef = useRef(0);
  const endFrameTokenRef = useRef(0);
  const videoMediaEpochRef = useRef(0);
  const imageMediaEpochRef = useRef(0);
  const uploadSlotSeqRef = useRef(0);
  const uploadSchedulerRef = useRef(createStudioUploadScheduler());
  const uploadFilesByIdRef = useRef<Map<string, File>>(new Map());
  const uploadAbortByIdRef = useRef<Map<string, AbortController>>(new Map());
  const startFrameFileRef = useRef<File | null>(null);
  const endFrameFileRef = useRef<File | null>(null);
  const startFrameAbortRef = useRef<AbortController | null>(null);
  const endFrameAbortRef = useRef<AbortController | null>(null);
  const lastUploadErrorToastAtRef = useRef(0);

  const videoReferenceImagesRef = useRef<StudioReferenceItem[]>([]);
  const imageReferenceImagesRef = useRef<StudioReferenceItem[]>([]);
  const startFrameRef = useRef<StudioReferenceItem | null>(null);
  const endFrameRef = useRef<StudioReferenceItem | null>(null);
  const referenceVideosRef = useRef<StudioReferenceMediaItem[]>([]);
  const referenceAudiosRef = useRef<StudioReferenceMediaItem[]>([]);
  const videoModelIdRef = useRef(videoModelId);
  const imageModelIdRef = useRef(imageModelId);
  const videoModelRef = useRef(videoModel);
  const imageModelRef = useRef(imageModel);
  const longImageOptionsRef = useRef(longImageOptions);
  videoReferenceImagesRef.current = videoReferenceImages;
  imageReferenceImagesRef.current = imageReferenceImages;
  startFrameRef.current = startFrame;
  endFrameRef.current = endFrame;
  referenceVideosRef.current = referenceVideos;
  referenceAudiosRef.current = referenceAudios;
  videoModelIdRef.current = videoModelId;
  imageModelIdRef.current = imageModelId;
  videoModelRef.current = videoModel;
  imageModelRef.current = imageModel;
  longImageOptionsRef.current = longImageOptions;

  const activeReferenceImages = kind === "video" ? videoReferenceImages : imageReferenceImages;

  const persistCurrentDraft = useCallback(
    (promptOverride?: string) => {
      saveStudioDraft({
        kind,
        prompt: promptOverride ?? prompt,
        videoModelId: videoModel.id,
        imageModelId: imageModel.id,
        videoComposerMode,
        videoAspectRatio,
        videoDuration,
        videoResolution,
        videoAudio,
        imageAspectRatio,
        imageSize,
        imageQuality,
        imageCount,
        imageBackground,
        imageWidth,
        imageHeight,
        midjourneyOptions,
        longImageOptions,
      });
    },
    [
      kind,
      prompt,
      videoModel.id,
      imageModel.id,
      videoComposerMode,
      videoAspectRatio,
      videoDuration,
      videoResolution,
      videoAudio,
      imageAspectRatio,
      imageSize,
      imageQuality,
      imageCount,
      imageBackground,
      imageWidth,
      imageHeight,
      midjourneyOptions,
      longImageOptions,
    ],
  );

  const commitStartFrame = useCallback((next: StudioReferenceItem | null) => {
    startFrameRef.current = next;
    setStartFrame(next);
  }, []);

  const commitEndFrame = useCallback((next: StudioReferenceItem | null) => {
    endFrameRef.current = next;
    setEndFrame(next);
  }, []);

  const notifyUploadFailureOnce = useCallback((message: string) => {
    const now = Date.now();
    if (now - lastUploadErrorToastAtRef.current < 1500) return;
    lastUploadErrorToastAtRef.current = now;
    toast.error(message);
  }, []);

  const disposeSlotResources = useCallback((id: string, previewUrl?: string) => {
    uploadAbortByIdRef.current.get(id)?.abort();
    uploadAbortByIdRef.current.delete(id);
    uploadFilesByIdRef.current.delete(id);
    revokeIfBlob(previewUrl);
  }, []);

  const clearFrameSlot = useCallback(
    (which: "start" | "end") => {
      if (which === "start") {
        startFrameTokenRef.current += 1;
        startFrameAbortRef.current?.abort();
        startFrameAbortRef.current = null;
        startFrameFileRef.current = null;
        revokeIfBlob(startFrameRef.current?.previewUrl);
        commitStartFrame(null);
      } else {
        endFrameTokenRef.current += 1;
        endFrameAbortRef.current?.abort();
        endFrameAbortRef.current = null;
        endFrameFileRef.current = null;
        revokeIfBlob(endFrameRef.current?.previewUrl);
        commitEndFrame(null);
      }
    },
    [commitStartFrame, commitEndFrame],
  );

  const commitVideoReferenceImages = useCallback(
    (updater: (prev: StudioReferenceItem[]) => StudioReferenceItem[]) => {
      const next = updater(videoReferenceImagesRef.current);
      videoReferenceImagesRef.current = next;
      setVideoReferenceImages(next);
      return next;
    },
    [],
  );

  const commitImageReferenceImages = useCallback(
    (updater: (prev: StudioReferenceItem[]) => StudioReferenceItem[]) => {
      const next = updater(imageReferenceImagesRef.current);
      imageReferenceImagesRef.current = next;
      setImageReferenceImages(next);
      return next;
    },
    [],
  );

  const commitReferenceVideos = useCallback(
    (updater: (prev: StudioReferenceMediaItem[]) => StudioReferenceMediaItem[]) => {
      const next = updater(referenceVideosRef.current);
      referenceVideosRef.current = next;
      setReferenceVideos(next);
      return next;
    },
    [],
  );

  const commitReferenceAudios = useCallback(
    (updater: (prev: StudioReferenceMediaItem[]) => StudioReferenceMediaItem[]) => {
      const next = updater(referenceAudiosRef.current);
      referenceAudiosRef.current = next;
      setReferenceAudios(next);
      return next;
    },
    [],
  );

  const markTaskBusy = useCallback((taskId: string, busy: boolean) => {
    if (busy) busyTasksRef.current.add(taskId);
    else busyTasksRef.current.delete(taskId);
    setBusyTaskIds(new Set(busyTasksRef.current));
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (
      latestUserIdRef.current &&
      (!accountAbortRef.current || accountAbortRef.current.signal.aborted)
    ) {
      accountAbortRef.current = new AbortController();
      accountOwnerRef.current = latestUserIdRef.current;
    }
    return () => {
      mountedRef.current = false;
      accountAbortRef.current?.abort();
      startFrameAbortRef.current?.abort();
      endFrameAbortRef.current?.abort();
      for (const controller of uploadAbortByIdRef.current.values()) {
        controller.abort();
      }
      uploadAbortByIdRef.current.clear();
      uploadFilesByIdRef.current.clear();
      for (const ref of videoReferenceImagesRef.current) revokeIfBlob(ref.previewUrl);
      for (const ref of imageReferenceImagesRef.current) revokeIfBlob(ref.previewUrl);
      revokeIfBlob(startFrameRef.current?.previewUrl);
      revokeIfBlob(endFrameRef.current?.previewUrl);
    };
  }, []);

  const hasUploadedReferences = videoReferenceImages.some((item) => item.uploadedUrl);
  const hasUploadedFrames = Boolean(
    startFrame?.uploadedUrl || (videoModel.supportsStartEndFrames && endFrame?.uploadedUrl),
  );

  useEffect(() => {
    const validRatios = resolveStudioVideoRatios(
      videoModel,
      videoComposerMode,
      hasUploadedFrames,
      hasUploadedReferences,
    );
    if (!validRatios.includes(videoAspectRatio)) {
      setVideoAspectRatio(
        videoModel.config.referenceModeAspectRatios
          ? videoModel.defaultRatio
          : (validRatios[0] ?? videoModel.defaultRatio),
      );
    }
  }, [videoModel, videoComposerMode, hasUploadedFrames, hasUploadedReferences, videoAspectRatio]);

  const history = useInfiniteQuery(
    {
      queryKey: ["marketing-history", "studio", confirmedUserId],
      queryFn: ({ pageParam, signal }) => {
        const acct = accountRequest(confirmedUserId, signal);
        return getStudioHistoryPage(
          { limit: 12, cursor: pageParam ?? undefined },
          { headers: acct.headers, init: acct.init },
        );
      },
      initialPageParam: null as HistoryInput["cursor"],
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      enabled: Boolean(confirmedUserId),
      refetchOnWindowFocus: true,
      refetchInterval: (query) =>
        query.state.data?.pages.some((page) =>
          page.tasks.some(
            (task) =>
              task.status === "awaiting_submission" || ACTIVE_TASK_STATUSES.has(task.status),
          ),
        )
          ? 5000
          : false,
    },
    queryClient,
  );
  const historyRef = useRef(history);
  historyRef.current = history;
  const handleLoadMoreHistory = useCallback(() => {
    const current = historyRef.current;
    if (current.hasNextPage && !current.isFetchingNextPage) {
      void current.fetchNextPage();
    }
  }, []);

  const allTasks = useMemo(
    () => (confirmedUserId ? (history.data?.pages.flatMap((page) => page.tasks) ?? []) : []),
    [history.data, confirmedUserId],
  );

  const allMediaFacts = useMemo<Record<string, StudioMediaFact>>(() => {
    if (!confirmedUserId) return {};
    const merged: Record<string, StudioMediaFact> = {};
    for (const page of history.data?.pages ?? []) {
      Object.assign(merged, page.mediaFacts);
    }
    return merged;
  }, [history.data, confirmedUserId]);

  const historyImages = useMemo(
    () => extractStudioGeneratedImages(allTasks, allMediaFacts),
    [allTasks, allMediaFacts],
  );

  const getUpscaleQuoteMicroUsd = useCallback(
    (task: StudioTask, mediaIndex = 0): number | null => {
      const target = task.results?.[mediaIndex] ?? task.results?.[0];
      if (target?.mediaType !== "image") return null;
      const fact = allMediaFacts[target.mediaId];
      const width = fact?.width ?? target.width;
      const height = fact?.height ?? target.height;
      if (!width || !height || width <= 0 || height <= 0) return null;
      return quoteUpscaleMicroUsd(
        { inputWidth: width, inputHeight: height, factor: "x2" },
        quoteRuntime,
      ).microUsd;
    },
    [allMediaFacts, quoteRuntime],
  );

  const activeTaskCount = useMemo(
    () =>
      allTasks.filter(
        (task) => task.status === "awaiting_submission" || ACTIVE_TASK_STATUSES.has(task.status),
      ).length,
    [allTasks],
  );

  useEffect(() => {
    onActiveTaskCountChange?.(activeTaskCount);
  }, [activeTaskCount, onActiveTaskCountChange]);

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allTasks.filter((task) => {
      const slug = getTaskMarketingToolMetadata(task)?.toolSlug ?? null;
      const isVideoTask =
        task.type === "video_generate" || task.results?.[0]?.mediaType === "video";
      if (filter === "video" && !isVideoTask) return false;
      if (filter === "image" && isVideoTask) return false;
      if (!query) return true;
      const title = resolveStudioOriginTitle(slug, task.type, locale).toLowerCase();
      const modelLabel = resolveStudioModelDisplayName(task.providerModel).toLowerCase();
      return (
        title.includes(query) ||
        modelLabel.includes(query) ||
        task.providerModel.toLowerCase().includes(query) ||
        (slug?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [allTasks, filter, searchQuery, locale]);

  const groupedTasks = useMemo(() => {
    const groups: Record<StudioDateBucket, StudioTask[]> = {
      today: [],
      yesterday: [],
      earlier: [],
    };
    for (const task of filteredTasks) {
      groups[resolveStudioDateBucket(task.createdAt)].push(task);
    }
    return (["today", "yesterday", "earlier"] as const)
      .filter((bucket) => groups[bucket].length > 0)
      .map((bucket) => ({ bucket, tasks: groups[bucket] }));
  }, [filteredTasks]);

  const selectedTask = useMemo(
    () =>
      selectedDetail ? (allTasks.find((item) => item.id === selectedDetail.taskId) ?? null) : null,
    [allTasks, selectedDetail],
  );

  const handleModeChange = useCallback((nextMode: StudioComposerMode) => {
    setAgentMode(nextMode === "agent");
    if (nextMode !== "agent") setKind(nextMode);
  }, []);

  const handleSelectVideoModel = useCallback(
    (nextModelId: string) => {
      const next = getStudioVideoModel(nextModelId, videoModels);
      if (next.id === videoModelIdRef.current) return;
      videoModelIdRef.current = next.id;
      videoModelRef.current = next;
      setVideoModelId(next.id);

      let nextMode = videoComposerMode;
      if (nextMode === "frames" && !next.supportsFramesMode) {
        nextMode = resolveDefaultVideoComposerMode(next);
      } else if (nextMode === "reference" && !next.supportsReferenceMode) {
        nextMode = resolveDefaultVideoComposerMode(next);
      }
      setVideoComposerMode(nextMode);

      if (!next.supportsFirstFrame) {
        const hadFrames = Boolean(startFrameRef.current || endFrameRef.current);
        clearFrameSlot("start");
        clearFrameSlot("end");
        if (hadFrames) {
          toast.info(
            isZh
              ? `${next.shortName} 不支持首帧输入，已移除首尾帧图片`
              : `${next.shortName} does not support frame inputs — removed frame image(s)`,
          );
        }
      } else if (!next.supportsStartEndFrames && endFrameRef.current) {
        clearFrameSlot("end");
        toast.info(
          isZh
            ? `${next.shortName} 不支持尾帧控制，已移除尾帧图片`
            : `${next.shortName} does not support end frames — removed end frame`,
        );
      }

      const validRatios = resolveStudioVideoRatios(
        next,
        nextMode,
        Boolean(next.supportsFirstFrame && startFrameRef.current?.uploadedUrl),
        videoReferenceImagesRef.current.some((item) => item.uploadedUrl),
      );
      setVideoAspectRatio((prev) => (validRatios.includes(prev) ? prev : next.defaultRatio));
      setVideoDuration((prev) => (next.durations.includes(prev) ? prev : next.defaultDuration));
      setVideoResolution((prev) =>
        next.resolutions.length === 0
          ? undefined
          : prev && next.resolutions.includes(prev)
            ? prev
            : next.defaultResolution,
      );

      const currentImages = videoReferenceImagesRef.current;
      if (currentImages.length > next.maxReferenceImages) {
        for (const dropped of currentImages.slice(next.maxReferenceImages)) {
          disposeSlotResources(dropped.id, dropped.previewUrl);
        }
        commitVideoReferenceImages((prev) => prev.slice(0, next.maxReferenceImages));
        toast.info(
          next.maxReferenceImages === 0
            ? isZh
              ? `${next.shortName} 不支持参考图，已移除参考图`
              : `${next.shortName} does not support reference images — removed existing images`
            : isZh
              ? `已按 ${next.shortName} 上限保留前 ${next.maxReferenceImages} 张参考图`
              : `Kept the first ${next.maxReferenceImages} reference images for ${next.shortName}`,
        );
      }

      const reconciledVideos = reconcileVideoClipsForModel(
        referenceVideosRef.current,
        next,
        "video",
      );
      if (reconciledVideos.dropped.length > 0) {
        for (const clip of reconciledVideos.dropped) {
          disposeSlotResources(clip.id);
        }
        commitReferenceVideos(() => reconciledVideos.kept);
        toast.info(
          isZh
            ? `已按 ${next.shortName} 的时长与数量限制调整参考视频`
            : `Adjusted reference videos to fit ${next.shortName} limits`,
        );
      }

      const reconciledAudios = reconcileVideoClipsForModel(
        referenceAudiosRef.current,
        next,
        "audio",
      );
      if (reconciledAudios.dropped.length > 0) {
        for (const clip of reconciledAudios.dropped) {
          disposeSlotResources(clip.id);
        }
        commitReferenceAudios(() => reconciledAudios.kept);
        toast.info(
          isZh
            ? `已按 ${next.shortName} 的时长与数量限制调整参考音频`
            : `Adjusted reference audio clips to fit ${next.shortName} limits`,
        );
      }
    },
    [
      videoModels,
      videoComposerMode,
      clearFrameSlot,
      disposeSlotResources,
      commitVideoReferenceImages,
      commitReferenceVideos,
      commitReferenceAudios,
      isZh,
    ],
  );

  const handleSelectImageModel = useCallback(
    (nextModelId: string) => {
      const next = getStudioImageModel(nextModelId, imageModels);
      if (next.id === imageModelIdRef.current) return;
      const prevWasCustomDims = imageModelRef.current.supportsCustomDimensions;
      imageModelIdRef.current = next.id;
      imageModelRef.current = next;
      setImageModelId(next.id);

      const nextRatio = next.ratios.includes(imageAspectRatio)
        ? imageAspectRatio
        : next.defaultRatio;
      setImageAspectRatio(nextRatio);

      const sanitizedMj = sanitizeMidjourneyOptions(next, midjourneyOptions);
      setMidjourneyOptions(sanitizedMj);

      const nextSize = next.supportsHd
        ? sanitizedMj.hd
          ? "2K"
          : "1K"
        : next.sizes.includes(imageSize)
          ? imageSize
          : next.defaultSize;
      setImageSize(nextSize);

      setImageQuality((prev) => (next.qualities.includes(prev) ? prev : next.defaultQuality));

      const maxCount = resolveMaxImageCount(next, nextSize);
      setImageCount((prev) => Math.max(1, Math.min(maxCount, prev)));

      if (next.supportsCustomDimensions) {
        if (nextRatio === "auto") {
          setImageWidth(undefined);
          setImageHeight(undefined);
        } else if (
          !prevWasCustomDims ||
          nextRatio !== imageAspectRatio ||
          !imageWidth ||
          !imageHeight
        ) {
          const defaults = getDefaultGptImage2Dimensions(nextRatio);
          setImageWidth(defaults?.width ?? 1024);
          setImageHeight(defaults?.height ?? 1024);
        }
      }

      const reconciled = reconcileImageReferencesForModel(
        imageReferenceImagesRef.current,
        next,
        longImageOptionsRef.current.skill,
      );
      if (reconciled.droppedIncompatible.length > 0 || reconciled.droppedExcess.length > 0) {
        for (const dropped of [...reconciled.droppedIncompatible, ...reconciled.droppedExcess]) {
          disposeSlotResources(dropped.id, dropped.previewUrl);
        }
        commitImageReferenceImages(() => reconciled.kept);
        const notice = formatImageReferenceReconcileNotice({
          droppedIncompatibleCount: reconciled.droppedIncompatible.length,
          droppedExcessCount: reconciled.droppedExcess.length,
          maxRefs: reconciled.maxRefs,
          modelShortName: next.shortName,
          isZh,
        });
        if (notice) toast.info(notice);
      }
    },
    [
      imageModels,
      imageAspectRatio,
      midjourneyOptions,
      imageSize,
      imageWidth,
      imageHeight,
      disposeSlotResources,
      commitImageReferenceImages,
      isZh,
    ],
  );

  useEffect(() => {
    if (videoModels.length > 0 && !activeVideoAvailable) {
      handleSelectVideoModel(videoModels[0].id);
      toast.info(
        isZh
          ? `原视频模型已暂停，已切换至 ${videoModels[0].shortName}，请确认${billingEnabled ? "参数与价格" : "参数"}`
          : `Previous video model paused — switched to ${videoModels[0].shortName}`,
      );
    }
  }, [videoModels, activeVideoAvailable, handleSelectVideoModel, isZh, billingEnabled]);

  useEffect(() => {
    if (imageModels.length > 0 && !activeImageAvailable) {
      handleSelectImageModel(imageModels[0].id);
      toast.info(
        isZh
          ? `原图片模型已暂停，已切换至 ${imageModels[0].shortName}，请确认${billingEnabled ? "参数与价格" : "参数"}`
          : `Previous image model paused — switched to ${imageModels[0].shortName}`,
      );
    }
  }, [imageModels, activeImageAvailable, handleSelectImageModel, isZh, billingEnabled]);

  const defaultsBillingRef = useRef(billingEnabled);
  useEffect(() => {
    if (defaultsBillingRef.current === billingEnabled) return;
    defaultsBillingRef.current = billingEnabled;
    setRequoteState(null);
    if (composerTouchedRef.current) return;
    const defaults = getStudioDefaults(billingEnabled, videoModels, imageModels);
    setKind(defaults.kind);
    handleSelectVideoModel(defaults.videoModelId);
    handleSelectImageModel(defaults.imageModelId);
    const video = videoModelRef.current;
    setVideoComposerMode(resolveDefaultVideoComposerMode(video));
    setVideoAspectRatio(video.defaultRatio);
    setVideoDuration(video.defaultDuration);
    setVideoResolution(video.defaultResolution);
    const image = imageModelRef.current;
    setImageAspectRatio(image.defaultRatio);
    setImageSize(image.defaultSize);
    setImageQuality(image.defaultQuality);
  }, [billingEnabled, videoModels, imageModels, handleSelectVideoModel, handleSelectImageModel]);

  const handleImageSizeChange = useCallback(
    (nextSize: ImageSize) => {
      setImageSize(nextSize);
      const maxCount = resolveMaxImageCount(imageModel, nextSize);
      setImageCount((prev) => Math.min(prev, maxCount));
    },
    [imageModel],
  );

  const handleImageAspectRatioChange = useCallback(
    (nextRatio: AspectRatio) => {
      setImageAspectRatio(nextRatio);
      if (imageModel.supportsCustomDimensions) {
        if (nextRatio === "auto") {
          setImageWidth(undefined);
          setImageHeight(undefined);
        } else {
          const defaults = getDefaultGptImage2Dimensions(nextRatio);
          if (defaults) {
            setImageWidth(defaults.width);
            setImageHeight(defaults.height);
          }
        }
      }
    },
    [imageModel.supportsCustomDimensions],
  );

  const handleLongImageOptionsChange = useCallback(
    (nextOptions: StudioLongImageState) => {
      longImageOptionsRef.current = nextOptions;
      setLongImageOptions(nextOptions);
      if (imageModelRef.current.longImage) {
        const reconciled = reconcileImageReferencesForModel(
          imageReferenceImagesRef.current,
          imageModelRef.current,
          nextOptions.skill,
        );
        if (reconciled.droppedIncompatible.length > 0 || reconciled.droppedExcess.length > 0) {
          for (const dropped of [...reconciled.droppedIncompatible, ...reconciled.droppedExcess]) {
            disposeSlotResources(dropped.id, dropped.previewUrl);
          }
          commitImageReferenceImages(() => reconciled.kept);
          const notice = formatImageReferenceReconcileNotice({
            droppedIncompatibleCount: reconciled.droppedIncompatible.length,
            droppedExcessCount: reconciled.droppedExcess.length,
            maxRefs: reconciled.maxRefs,
            modelShortName: imageModelRef.current.shortName,
            isZh,
          });
          if (notice) toast.info(notice);
        }
      }
    },
    [disposeSlotResources, commitImageReferenceImages, isZh],
  );

  const uploadedRefImageUrls = useMemo(
    () => activeReferenceImages.flatMap((item) => (item.uploadedUrl ? [item.uploadedUrl] : [])),
    [activeReferenceImages],
  );

  const uploadedRefVideos = useMemo(
    () =>
      referenceVideos.flatMap((item) =>
        item.uploadedUrl ? [{ url: item.uploadedUrl, durationSeconds: item.durationSeconds }] : [],
      ),
    [referenceVideos],
  );

  const uploadedRefAudios = useMemo(
    () =>
      referenceAudios.flatMap((item) =>
        item.uploadedUrl ? [{ url: item.uploadedUrl, durationSeconds: item.durationSeconds }] : [],
      ),
    [referenceAudios],
  );

  const activeReferenceFileIssue = useMemo(() => {
    if (kind !== "image" || !imageModel.longImage) return null;
    for (const item of imageReferenceImages) {
      if (item.probing || item.uploading || item.failed) continue;
      if (!item.meta) {
        return isZh
          ? "未能读取参考图尺寸与格式，请重新上传有效的 JPG/PNG 图片。"
          : "Reference image dimensions could not be verified — upload a valid JPG or PNG.";
      }
      const issue = klingLongImageReferenceIssue(item.meta);
      if (issue) return issue.message;
    }
    return null;
  }, [kind, imageModel.longImage, imageReferenceImages, isZh]);

  const effectiveImageSize = imageModel.supportsHd
    ? midjourneyOptions.hd
      ? "2K"
      : "1K"
    : imageSize;

  const activeMediaStatusInput = {
    kind,
    videoModel,
    videoComposerMode,
    videoReferenceImages,
    imageReferenceImages,
    startFrame,
    endFrame,
    referenceVideos,
    referenceAudios,
  };
  const isUploadingMedia = computeActiveComposerUploading(activeMediaStatusInput);
  const hasFailedMedia = computeActiveComposerFailedMedia(activeMediaStatusInput);

  const activeModelUnavailable =
    kind === "video" ? videoModels.length === 0 : imageModels.length === 0;

  const composition = useMemo(
    () =>
      resolveNormalizedStudioComposition({
        kind,
        prompt,
        activeModelUnavailable,
        isUploading: isUploadingMedia,
        hasFailedMedia,
        videoModel,
        videoComposerMode,
        videoAspectRatio,
        videoDuration,
        videoResolution,
        videoAudio,
        startImageUrl: startFrame?.uploadedUrl,
        endImageUrl: endFrame?.uploadedUrl,
        referenceVideoUrls: uploadedRefVideos,
        referenceAudioUrls: uploadedRefAudios,
        imageModel,
        imageAspectRatio,
        imageSize: effectiveImageSize,
        imageQuality,
        imageCount,
        imageBackground,
        imageWidth,
        imageHeight,
        midjourneyOptions,
        longImageOptions,
        referenceImageUrls: uploadedRefImageUrls,
        attachedReferenceImageCount: activeReferenceImages.length,
        referenceFileIssue: activeReferenceFileIssue,
        billingEnabled,
        quoteRuntime,
      }),
    [
      kind,
      prompt,
      activeModelUnavailable,
      isUploadingMedia,
      hasFailedMedia,
      videoModel,
      videoComposerMode,
      videoAspectRatio,
      videoDuration,
      videoResolution,
      videoAudio,
      startFrame?.uploadedUrl,
      endFrame?.uploadedUrl,
      uploadedRefVideos,
      uploadedRefAudios,
      imageModel,
      imageAspectRatio,
      effectiveImageSize,
      imageQuality,
      imageCount,
      imageBackground,
      imageWidth,
      imageHeight,
      midjourneyOptions,
      longImageOptions,
      uploadedRefImageUrls,
      activeReferenceImages.length,
      activeReferenceFileIssue,
      billingEnabled,
      quoteRuntime,
    ],
  );

  const activeRequote =
    requoteState && requoteState.requestIdentity === composition.requestIdentity
      ? requoteState
      : null;

  const showBlockingHint = Boolean(
    activeModelUnavailable ||
      prompt.trim().length > 0 ||
      activeReferenceImages.length > 0 ||
      (kind === "video" &&
        Boolean(
          startFrame || endFrame || referenceVideos.length > 0 || referenceAudios.length > 0,
        )) ||
      (billingEnabled && composition.quoteMicroUsd === null),
  );

  const invalidateHistory = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["marketing-history"] }),
      queryClient.invalidateQueries({ queryKey: ["user", "me"] }),
    ]);
  }, []);

  const requireAuthOrGate = useCallback(() => {
    if (userId) return true;
    persistCurrentDraft();
    setShowAuthGate(true);
    return false;
  }, [userId, persistCurrentDraft]);

  const runFrameUpload = useCallback(
    async (
      which: "start" | "end",
      itemId: string,
      previewUrl: string,
      file: File,
      token: number,
    ) => {
      const tokenRef = which === "start" ? startFrameTokenRef : endFrameTokenRef;
      const fileRef = which === "start" ? startFrameFileRef : endFrameFileRef;
      const abortRef = which === "start" ? startFrameAbortRef : endFrameAbortRef;
      const commitFrame = which === "start" ? commitStartFrame : commitEndFrame;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      fileRef.current = file;
      commitFrame({ id: itemId, previewUrl, uploading: true, failed: false });

      try {
        const uploadedUrl = await uploadSchedulerRef.current.run(
          ({ signal, acquirePresignSlot }) =>
            uploadStudioImageQuiet(file, userId, { signal, acquirePresignSlot }),
          controller.signal,
        );
        if (controller.signal.aborted || tokenRef.current !== token) {
          return;
        }
        fileRef.current = null;
        abortRef.current = null;
        commitFrame({ id: itemId, previewUrl, uploadedUrl, uploading: false, failed: false });
      } catch (error) {
        if (controller.signal.aborted || isAbortUploadError(error) || tokenRef.current !== token) {
          return;
        }
        const message = getErrorMessage(
          error,
          which === "start"
            ? isZh
              ? "首帧上传失败"
              : "Start frame upload failed"
            : isZh
              ? "尾帧上传失败"
              : "End frame upload failed",
        );
        commitFrame({
          id: itemId,
          previewUrl,
          uploading: false,
          failed: true,
          errorMessage: message,
        });
        notifyUploadFailureOnce(message);
      }
    },
    [commitStartFrame, commitEndFrame, userId, notifyUploadFailureOnce, isZh],
  );

  const handlePickStartFrame = useCallback(
    async (file: File) => {
      if (!requireAuthOrGate() || !userId) return;
      const token = startFrameTokenRef.current + 1;
      startFrameTokenRef.current = token;
      const previewUrl = URL.createObjectURL(file);
      revokeIfBlob(startFrameRef.current?.previewUrl);
      await runFrameUpload("start", `start-${token}`, previewUrl, file, token);
    },
    [requireAuthOrGate, userId, runFrameUpload],
  );

  const handleRetryStartFrame = useCallback(() => {
    const current = startFrameRef.current;
    const file = startFrameFileRef.current;
    if (!current || !file || !userId) return;
    void runFrameUpload("start", current.id, current.previewUrl, file, startFrameTokenRef.current);
  }, [runFrameUpload, userId]);

  const handleRemoveStartFrame = useCallback(() => {
    clearFrameSlot("start");
  }, [clearFrameSlot]);

  const handlePickEndFrame = useCallback(
    async (file: File) => {
      if (!requireAuthOrGate() || !userId) return;
      const token = endFrameTokenRef.current + 1;
      endFrameTokenRef.current = token;
      const previewUrl = URL.createObjectURL(file);
      revokeIfBlob(endFrameRef.current?.previewUrl);
      await runFrameUpload("end", `end-${token}`, previewUrl, file, token);
    },
    [requireAuthOrGate, userId, runFrameUpload],
  );

  const handleRetryEndFrame = useCallback(() => {
    const current = endFrameRef.current;
    const file = endFrameFileRef.current;
    if (!current || !file || !userId) return;
    void runFrameUpload("end", current.id, current.previewUrl, file, endFrameTokenRef.current);
  }, [runFrameUpload, userId]);

  const handleRemoveEndFrame = useCallback(() => {
    clearFrameSlot("end");
  }, [clearFrameSlot]);

  const handleSwapFrames = useCallback(() => {
    const currentStart = startFrameRef.current;
    const currentEnd = endFrameRef.current;
    if (
      !currentStart ||
      !currentEnd ||
      currentStart.uploading ||
      currentEnd.uploading ||
      currentStart.failed ||
      currentEnd.failed
    ) {
      return;
    }
    commitStartFrame(currentEnd);
    commitEndFrame(currentStart);
  }, [commitStartFrame, commitEndFrame]);

  const executeImageSlotUpload = useCallback(
    async (
      itemId: string,
      file: File,
      isVideoTarget: boolean,
      epoch: number,
      controller: AbortController,
    ) => {
      const epochRef = isVideoTarget ? videoMediaEpochRef : imageMediaEpochRef;
      const listRef = isVideoTarget ? videoReferenceImagesRef : imageReferenceImagesRef;
      const commitList = isVideoTarget ? commitVideoReferenceImages : commitImageReferenceImages;

      const existing = listRef.current.find((entry) => entry.id === itemId);
      if (!existing) return;
      let meta = existing.meta;

      if (!meta && existing.probing) {
        try {
          meta = await probeLocalImageMetadata(file);
        } catch {
          meta = undefined;
        }
        if (
          controller.signal.aborted ||
          epochRef.current !== epoch ||
          !listRef.current.some((entry) => entry.id === itemId)
        ) {
          return;
        }
        if (!isVideoTarget && imageModelRef.current.longImage) {
          if (!meta) {
            const current = listRef.current.find((entry) => entry.id === itemId);
            disposeSlotResources(itemId, current?.previewUrl);
            commitList((prev) => prev.filter((entry) => entry.id !== itemId));
            toast.error(
              isZh
                ? "未能读取图片尺寸，请上传有效的 JPG 或 PNG 图片"
                : "Could not read image dimensions — upload a valid JPG or PNG",
            );
            return;
          }
          const issue = klingLongImageReferenceIssue(meta);
          if (issue) {
            const current = listRef.current.find((entry) => entry.id === itemId);
            disposeSlotResources(itemId, current?.previewUrl);
            commitList((prev) => prev.filter((entry) => entry.id !== itemId));
            toast.error(issue.message);
            return;
          }
        }
        commitList((prev) =>
          prev.map((entry) => (entry.id === itemId ? { ...entry, meta, probing: false } : entry)),
        );
      }

      try {
        const uploadedUrl = await uploadSchedulerRef.current.run(
          ({ signal, acquirePresignSlot }) =>
            uploadStudioImageQuiet(file, userId, { signal, acquirePresignSlot }),
          controller.signal,
        );
        if (
          controller.signal.aborted ||
          epochRef.current !== epoch ||
          !listRef.current.some((entry) => entry.id === itemId)
        ) {
          return;
        }
        const latestMax = isVideoTarget
          ? videoModelRef.current.maxReferenceImages
          : resolveStudioImageMaxReferenceImages(
              imageModelRef.current,
              longImageOptionsRef.current.skill,
            );
        const itemIndex = listRef.current.findIndex((entry) => entry.id === itemId);
        const itemValid =
          isVideoTarget ||
          !imageModelRef.current.longImage ||
          Boolean(meta && !klingLongImageReferenceIssue(meta));
        if (!itemValid || itemIndex < 0 || itemIndex >= latestMax) {
          const current = listRef.current.find((entry) => entry.id === itemId);
          disposeSlotResources(itemId, current?.previewUrl);
          commitList((prev) => prev.filter((entry) => entry.id !== itemId));
          toast.info(
            !itemValid
              ? isZh
                ? "Kling 长图仅支持可校验尺寸的 JPG/PNG（边长 ≥300px，比例 2:5–5:2），已移除不兼容参考图"
                : "Removed an uploaded reference incompatible with Kling Long Image"
              : isZh
                ? `当前模式最多支持 ${latestMax} 张参考图，已移除多余图片`
                : `Removed an excess reference beyond the ${latestMax}-image limit`,
          );
          return;
        }
        uploadFilesByIdRef.current.delete(itemId);
        uploadAbortByIdRef.current.delete(itemId);
        commitList((prev) =>
          prev.map((entry) =>
            entry.id === itemId
              ? {
                  ...entry,
                  meta,
                  probing: false,
                  uploadedUrl,
                  uploading: false,
                  failed: false,
                  errorMessage: undefined,
                }
              : entry,
          ),
        );
      } catch (error) {
        if (
          controller.signal.aborted ||
          isAbortUploadError(error) ||
          epochRef.current !== epoch ||
          !listRef.current.some((entry) => entry.id === itemId)
        ) {
          return;
        }
        const message = getErrorMessage(
          error,
          isZh ? "参考图上传失败，请重试" : "Reference upload failed",
        );
        commitList((prev) =>
          prev.map((entry) =>
            entry.id === itemId
              ? {
                  ...entry,
                  meta,
                  probing: false,
                  uploading: false,
                  failed: true,
                  errorMessage: message,
                }
              : entry,
          ),
        );
        notifyUploadFailureOnce(message);
      }
    },
    [
      commitVideoReferenceImages,
      commitImageReferenceImages,
      disposeSlotResources,
      notifyUploadFailureOnce,
      userId,
      isZh,
    ],
  );

  const handlePickReferenceImages = useCallback(
    async (files: File[]) => {
      if (!requireAuthOrGate() || !userId) return;

      const isVideoTarget = kind === "video";
      const epochRef = isVideoTarget ? videoMediaEpochRef : imageMediaEpochRef;
      const listRef = isVideoTarget ? videoReferenceImagesRef : imageReferenceImagesRef;
      const commitList = isVideoTarget ? commitVideoReferenceImages : commitImageReferenceImages;

      const epoch = epochRef.current;
      const maxAllowed = isVideoTarget
        ? videoModelRef.current.maxReferenceImages
        : resolveStudioImageMaxReferenceImages(
            imageModelRef.current,
            longImageOptionsRef.current.skill,
          );
      const available = Math.max(0, maxAllowed - listRef.current.length);
      if (available <= 0) {
        toast.info(
          isZh
            ? `当前模型最多添加 ${maxAllowed} 张参考图`
            : `This model supports up to ${maxAllowed} reference images`,
        );
        return;
      }

      const accepted = files.slice(0, available);
      if (files.length > accepted.length) {
        toast.info(
          isZh
            ? `已选取前 ${accepted.length} 张参考图（当前上限 ${maxAllowed} 张）`
            : `Added the first ${accepted.length} reference images (limit ${maxAllowed})`,
        );
      }

      const reserved: { itemId: string; file: File; controller: AbortController }[] = [];
      const reservedItems: StudioReferenceItem[] = [];
      for (const file of accepted) {
        uploadSlotSeqRef.current += 1;
        const itemId = `studio-ref-${Date.now()}-${uploadSlotSeqRef.current}`;
        const previewUrl = URL.createObjectURL(file);
        const controller = new AbortController();
        uploadFilesByIdRef.current.set(itemId, file);
        uploadAbortByIdRef.current.set(itemId, controller);
        reserved.push({ itemId, file, controller });
        reservedItems.push({
          id: itemId,
          previewUrl,
          uploading: true,
          probing: true,
          failed: false,
        });
      }
      commitList((prev) => [...prev, ...reservedItems]);

      await Promise.all(
        reserved.map(({ itemId, file, controller }) =>
          executeImageSlotUpload(itemId, file, isVideoTarget, epoch, controller),
        ),
      );
    },
    [
      requireAuthOrGate,
      userId,
      kind,
      commitVideoReferenceImages,
      commitImageReferenceImages,
      executeImageSlotUpload,
      isZh,
    ],
  );

  const handleRetryReferenceImage = useCallback(
    (id: string) => {
      const isVideoTarget = kind === "video";
      const file = uploadFilesByIdRef.current.get(id);
      if (!file || !userId) return;
      const epochRef = isVideoTarget ? videoMediaEpochRef : imageMediaEpochRef;
      const commitList = isVideoTarget ? commitVideoReferenceImages : commitImageReferenceImages;
      uploadAbortByIdRef.current.get(id)?.abort();
      const controller = new AbortController();
      uploadAbortByIdRef.current.set(id, controller);
      commitList((prev) =>
        prev.map((entry) =>
          entry.id === id
            ? { ...entry, uploading: true, failed: false, errorMessage: undefined }
            : entry,
        ),
      );
      void executeImageSlotUpload(id, file, isVideoTarget, epochRef.current, controller);
    },
    [kind, userId, commitVideoReferenceImages, commitImageReferenceImages, executeImageSlotUpload],
  );

  const handleRemoveReferenceImage = useCallback(
    (id: string) => {
      const listRef = kind === "video" ? videoReferenceImagesRef : imageReferenceImagesRef;
      const commitList = kind === "video" ? commitVideoReferenceImages : commitImageReferenceImages;
      const target = listRef.current.find((item) => item.id === id);
      disposeSlotResources(id, target?.previewUrl);
      commitList((prev) => prev.filter((item) => item.id !== id));
    },
    [kind, commitVideoReferenceImages, commitImageReferenceImages, disposeSlotResources],
  );

  const executeClipSlotUpload = useCallback(
    async (
      clipId: string,
      file: File,
      mediaKind: "video" | "audio",
      epoch: number,
      controller: AbortController,
    ) => {
      const listRef = mediaKind === "video" ? referenceVideosRef : referenceAudiosRef;
      const commitList = mediaKind === "video" ? commitReferenceVideos : commitReferenceAudios;
      const existing = listRef.current.find((item) => item.id === clipId);
      if (!existing) return;

      if (existing.probing || existing.durationSeconds <= 0) {
        let probedDuration: number;
        try {
          probedDuration = await probeLocalMediaDurationSeconds(file, mediaKind);
        } catch {
          if (
            controller.signal.aborted ||
            videoMediaEpochRef.current !== epoch ||
            !listRef.current.some((item) => item.id === clipId)
          ) {
            return;
          }
          disposeSlotResources(clipId);
          commitList((prev) => prev.filter((item) => item.id !== clipId));
          toast.error(
            isZh
              ? "未能读取该音视频文件的有效时长，请更换 MP4/MOV/WebM 或 MP3/WAV/M4A 后重试"
              : "Could not read clip duration — try another supported media file",
          );
          return;
        }
        if (
          controller.signal.aborted ||
          videoMediaEpochRef.current !== epoch ||
          !listRef.current.some((item) => item.id === clipId)
        ) {
          return;
        }
        commitList((prev) =>
          prev.map((item) =>
            item.id === clipId
              ? { ...item, durationSeconds: probedDuration, probing: false }
              : item,
          ),
        );
        const reconciled = reconcileVideoClipsForModel(
          listRef.current,
          videoModelRef.current,
          mediaKind,
        );
        if (reconciled.dropped.length > 0) {
          const budgetCheck = clipsFitStudioModelBudget(
            listRef.current.filter((item) => !item.probing),
            videoModelRef.current,
            mediaKind,
          );
          for (const dropped of reconciled.dropped) {
            disposeSlotResources(dropped.id);
          }
          commitList(() => reconciled.kept);
          toast.error(
            !budgetCheck.ok
              ? budgetCheck.message[locale]
              : isZh
                ? `已按 ${videoModelRef.current.shortName} 的时长与数量限制调整参考${mediaKind === "video" ? "视频" : "音频"}`
                : `Adjusted reference ${mediaKind} clips to fit ${videoModelRef.current.shortName} limits`,
          );
          if (reconciled.dropped.some((dropped) => dropped.id === clipId)) {
            return;
          }
        }
      }

      try {
        const uploadedUrl = await uploadSchedulerRef.current.run(
          ({ signal, acquirePresignSlot }) =>
            uploadStudioReferenceMediaQuiet(file, { owner: userId, signal, acquirePresignSlot }),
          controller.signal,
        );
        if (
          controller.signal.aborted ||
          videoMediaEpochRef.current !== epoch ||
          !listRef.current.some((item) => item.id === clipId)
        ) {
          return;
        }
        const reconciled = reconcileVideoClipsForModel(
          listRef.current,
          videoModelRef.current,
          mediaKind,
        );
        if (!reconciled.kept.some((item) => item.id === clipId)) {
          disposeSlotResources(clipId);
          commitList((prev) => prev.filter((item) => item.id !== clipId));
          toast.info(
            isZh
              ? `已按 ${videoModelRef.current.shortName} 限制移除超出的参考${mediaKind === "video" ? "视频" : "音频"}`
              : `Removed a reference ${mediaKind} clip beyond ${videoModelRef.current.shortName} limits`,
          );
          return;
        }
        uploadFilesByIdRef.current.delete(clipId);
        uploadAbortByIdRef.current.delete(clipId);
        commitList((prev) =>
          prev.map((item) =>
            item.id === clipId
              ? {
                  ...item,
                  probing: false,
                  uploadedUrl,
                  uploading: false,
                  failed: false,
                  errorMessage: undefined,
                }
              : item,
          ),
        );
      } catch (error) {
        if (
          controller.signal.aborted ||
          isAbortUploadError(error) ||
          videoMediaEpochRef.current !== epoch ||
          !listRef.current.some((item) => item.id === clipId)
        ) {
          return;
        }
        const message = getErrorMessage(
          error,
          mediaKind === "video"
            ? isZh
              ? "参考视频上传失败（支持 MP4/MOV/WebM）"
              : "Reference video upload failed"
            : isZh
              ? "参考音频上传失败（支持 MP3/M4A/WAV/OGG）"
              : "Reference audio upload failed",
        );
        commitList((prev) =>
          prev.map((item) =>
            item.id === clipId
              ? {
                  ...item,
                  probing: false,
                  uploading: false,
                  failed: true,
                  errorMessage: message,
                }
              : item,
          ),
        );
        notifyUploadFailureOnce(message);
      }
    },
    [
      commitReferenceVideos,
      commitReferenceAudios,
      disposeSlotResources,
      notifyUploadFailureOnce,
      userId,
      isZh,
      locale,
    ],
  );

  const handlePickReferenceMedia = useCallback(
    async (files: File[], mediaKind: "video" | "audio") => {
      if (!requireAuthOrGate() || !userId) return;
      const epoch = videoMediaEpochRef.current;
      const targetModel = videoModelRef.current;
      const maxSlots =
        mediaKind === "video" ? targetModel.maxReferenceVideos : targetModel.maxReferenceAudios;
      const listRef = mediaKind === "video" ? referenceVideosRef : referenceAudiosRef;
      const commitList = mediaKind === "video" ? commitReferenceVideos : commitReferenceAudios;
      const availableSlots = Math.max(0, maxSlots - listRef.current.length);
      if (availableSlots <= 0) {
        toast.info(
          isZh
            ? `当前模型最多添加 ${maxSlots} 个参考${mediaKind === "video" ? "视频" : "音频"}`
            : `This model supports up to ${maxSlots} reference ${mediaKind} clips`,
        );
        return;
      }

      const accepted = files.slice(0, availableSlots);
      if (files.length > accepted.length) {
        toast.info(
          isZh
            ? `已选取前 ${accepted.length} 个参考${mediaKind === "video" ? "视频" : "音频"}（当前上限 ${maxSlots} 个）`
            : `Added the first ${accepted.length} reference ${mediaKind} clips (limit ${maxSlots})`,
        );
      }

      const reserved: { clipId: string; file: File; controller: AbortController }[] = [];
      const reservedClips: StudioReferenceMediaItem[] = [];
      for (const file of accepted) {
        uploadSlotSeqRef.current += 1;
        const clipId = `studio-${mediaKind}-${Date.now()}-${uploadSlotSeqRef.current}`;
        const controller = new AbortController();
        uploadFilesByIdRef.current.set(clipId, file);
        uploadAbortByIdRef.current.set(clipId, controller);
        reserved.push({ clipId, file, controller });
        reservedClips.push({
          id: clipId,
          previewName: file.name,
          durationSeconds: 0,
          uploading: true,
          probing: true,
          failed: false,
        });
      }
      commitList((prev) => [...prev, ...reservedClips]);

      await Promise.all(
        reserved.map(({ clipId, file, controller }) =>
          executeClipSlotUpload(clipId, file, mediaKind, epoch, controller),
        ),
      );
    },
    [
      requireAuthOrGate,
      userId,
      commitReferenceVideos,
      commitReferenceAudios,
      executeClipSlotUpload,
      isZh,
    ],
  );

  const handleRetryReferenceVideo = useCallback(
    (id: string) => {
      const file = uploadFilesByIdRef.current.get(id);
      if (!file || !userId) return;
      uploadAbortByIdRef.current.get(id)?.abort();
      const controller = new AbortController();
      uploadAbortByIdRef.current.set(id, controller);
      commitReferenceVideos((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, uploading: true, failed: false, errorMessage: undefined }
            : item,
        ),
      );
      void executeClipSlotUpload(id, file, "video", videoMediaEpochRef.current, controller);
    },
    [userId, commitReferenceVideos, executeClipSlotUpload],
  );

  const handleRetryReferenceAudio = useCallback(
    (id: string) => {
      const file = uploadFilesByIdRef.current.get(id);
      if (!file || !userId) return;
      uploadAbortByIdRef.current.get(id)?.abort();
      const controller = new AbortController();
      uploadAbortByIdRef.current.set(id, controller);
      commitReferenceAudios((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, uploading: true, failed: false, errorMessage: undefined }
            : item,
        ),
      );
      void executeClipSlotUpload(id, file, "audio", videoMediaEpochRef.current, controller);
    },
    [userId, commitReferenceAudios, executeClipSlotUpload],
  );

  const handleRemoveReferenceVideo = useCallback(
    (id: string) => {
      disposeSlotResources(id);
      commitReferenceVideos((prev) => prev.filter((item) => item.id !== id));
    },
    [disposeSlotResources, commitReferenceVideos],
  );

  const handleRemoveReferenceAudio = useCallback(
    (id: string) => {
      disposeSlotResources(id);
      commitReferenceAudios((prev) => prev.filter((item) => item.id !== id));
    },
    [disposeSlotResources, commitReferenceAudios],
  );

  const handleSubmit = useCallback(async () => {
    const submittedRawPrompt = prompt;
    if (submittingRef.current || isUploadingMedia || composition.blockingIssue) {
      return;
    }

    const ownerAtStart = confirmedUserId ?? userId;
    if (!ownerAtStart) {
      persistCurrentDraft(submittedRawPrompt.trim());
      setShowAuthGate(true);
      return;
    }
    if (offerAiSource()) return;
    const storeUserAtStart = getCurrentUserId();
    const ownerSignal = getStudioOwnerSignal(ownerAtStart);

    const identity = composition.requestIdentity;
    if (!identity) return;
    const baseMicroUsd = composition.quoteMicroUsd;
    const approvedMicroUsd = activeRequote ? activeRequote.microUsd : baseMicroUsd;
    const idempotencyKey =
      billingEnabled && approvedMicroUsd === null
        ? undefined
        : submissionTrackerRef.current.begin(identity, approvedMicroUsd ?? 0);

    submittingRef.current = true;
    setShowAuthGate(false);
    setSubmitting(true);
    try {
      const prepareMediaUrl = async (url: string) => {
        if (isReusableBerryonMediaUrl(url)) return url;
        const cacheKey = `${ownerAtStart}::${url}`;
        const cached = preparedUploadCacheRef.current.get(cacheKey);
        if (cached) return cached;
        const uploaded = await ensureMarketingUploadUrl(url, ownerAtStart);
        if (isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) {
          preparedUploadCacheRef.current.set(cacheKey, uploaded);
        }
        return uploaded;
      };

      if (kind === "video" && composition.videoPayload) {
        const preparedStart = composition.videoPayload.startImage
          ? await prepareMediaUrl(composition.videoPayload.startImage)
          : undefined;
        const preparedEnd = composition.videoPayload.endImage
          ? await prepareMediaUrl(composition.videoPayload.endImage)
          : undefined;
        let preparedRefs: string[] | undefined;
        if (composition.videoPayload.referenceImages?.length) {
          preparedRefs = [];
          for (const url of composition.videoPayload.referenceImages) {
            preparedRefs.push(await prepareMediaUrl(url));
          }
        }
        if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;

        await submitGenerationCommand(async (headers) => {
          const acct = resolveStudioAccountRequest(ownerAtStart, storeUserAtStart, ownerSignal);
          return unwrap(
            quietApi.api["marketing-tools"].video.$post(
              {
                json: {
                  ...composition.videoPayload!,
                  ...(preparedStart ? { startImage: preparedStart } : {}),
                  ...(preparedEnd ? { endImage: preparedEnd } : {}),
                  ...(preparedRefs ? { referenceImages: preparedRefs } : {}),
                  ...(billingEnabled && approvedMicroUsd !== null ? { approvedMicroUsd } : {}),
                },
              },
              { headers: { ...headers, ...acct.headers }, init: acct.init },
            ),
          );
        }, idempotencyKey);
      } else if (kind === "image" && composition.imagePayload) {
        let preparedRefs: string[] | undefined;
        if (composition.imagePayload.referenceImages?.length) {
          preparedRefs = [];
          for (const url of composition.imagePayload.referenceImages) {
            preparedRefs.push(await prepareMediaUrl(url));
          }
        }
        if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;

        await submitGenerationCommand(async (headers) => {
          const acct = resolveStudioAccountRequest(ownerAtStart, storeUserAtStart, ownerSignal);
          return unwrap(
            quietApi.api["marketing-tools"].generate.$post(
              {
                json: {
                  ...composition.imagePayload!,
                  ...(preparedRefs ? { referenceImages: preparedRefs } : {}),
                  ...(billingEnabled && approvedMicroUsd !== null ? { approvedMicroUsd } : {}),
                },
              },
              { headers: { ...headers, ...acct.headers }, init: acct.init },
            ),
          );
        }, idempotencyKey);
      } else {
        return;
      }

      if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
      if (idempotencyKey) {
        submissionTrackerRef.current.finish(identity, idempotencyKey);
      }
      setRequoteState(null);
      toast.success(
        kind === "video"
          ? isZh
            ? "视频任务已提交，正在后台渲染"
            : "Video task submitted"
          : isZh
            ? "图片任务已提交，正在生成"
            : "Image task submitted",
      );
      setPrompt((curr) => (curr === submittedRawPrompt ? "" : curr));
      clearStudioDraft();
      await invalidateHistory();
    } catch (error) {
      if (
        isAbortUploadError(error) ||
        !isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)
      ) {
        return;
      }
      const need = explainAiNeed(error);
      if (need) {
        if (idempotencyKey && need !== "cloudUnreachable") {
          submissionTrackerRef.current.finish(identity, idempotencyKey);
        }
        return;
      }
      if (error instanceof ApiError && (error.status === 401 || error.code === "UNAUTHORIZED")) {
        if (idempotencyKey) {
          submissionTrackerRef.current.finish(identity, idempotencyKey);
        }
        persistCurrentDraft(submittedRawPrompt);
        setShowAuthGate(true);
        toast.error(
          isZh
            ? "登录状态已过期，已为你暂存当前内容，请重新登录"
            : "Session expired — your draft was saved, please sign in again",
        );
        return;
      }
      if (
        error instanceof ApiError &&
        error.code === "QUOTE_CHANGED" &&
        idempotencyKey &&
        approvedMicroUsd !== null
      ) {
        const nextRequote = readStudioQuoteChangedError(
          error,
          identity,
          idempotencyKey,
          approvedMicroUsd,
        );
        if (nextRequote) {
          setRequoteState(nextRequote);
        }
        void refreshWebPricingTariffs({ force: true });
        toast.info(
          isZh
            ? "实时报价已更新，请确认新价格后再次点击生成"
            : "Live price updated — confirm the new price and click generate again",
        );
        return;
      }

      if (
        error instanceof ApiError &&
        idempotencyKey &&
        typeof error.status === "number" &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408 &&
        error.status !== 429
      ) {
        submissionTrackerRef.current.finish(identity, idempotencyKey);
      }

      if (error instanceof ApiError && error.code === "INSUFFICIENT_BALANCE") {
        toast.error(isZh ? "账户余额不足，请先充值" : "Insufficient balance");
        openRecharge();
      } else {
        toast.error(
          getErrorMessage(error, isZh ? "提交生成失败，请稍后重试" : "Failed to submit generation"),
        );
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  }, [
    prompt,
    isUploadingMedia,
    composition,
    confirmedUserId,
    userId,
    getStudioOwnerSignal,
    isStudioOwnerLive,
    persistCurrentDraft,
    activeRequote,
    billingEnabled,
    kind,
    resolveStudioAccountRequest,
    isZh,
    invalidateHistory,
    openRecharge,
  ]);

  const captureComposer = (target: StudioMediaKind): StudioComposerState => {
    const base = { kind, prompt };
    if (target === "video") {
      const [start] = startFrameRef.current ? keepUploadedReferences([startFrameRef.current]) : [];
      const [end] = endFrameRef.current ? keepUploadedReferences([endFrameRef.current]) : [];
      return {
        ...base,
        target,
        video: {
          model: videoModel,
          mode: videoComposerMode,
          aspectRatio: videoAspectRatio,
          duration: videoDuration,
          resolution: videoResolution,
          audio: videoAudio,
          startFrame: start ?? null,
          endFrame: end ?? null,
          referenceImages: keepUploadedReferences(videoReferenceImagesRef.current),
          referenceVideos: keepUploadedReferences(referenceVideosRef.current),
          referenceAudios: keepUploadedReferences(referenceAudiosRef.current),
        },
      };
    }
    return {
      ...base,
      target,
      image: {
        model: imageModel,
        aspectRatio: imageAspectRatio,
        size: imageSize,
        quality: imageQuality,
        count: imageCount,
        background: imageBackground,
        width: imageWidth,
        height: imageHeight,
        midjourneyOptions,
        longImageOptions,
        referenceImages: keepUploadedReferences(imageReferenceImagesRef.current),
      },
    };
  };

  const applyComposer = (next: StudioComposerState) => {
    composerTouchedRef.current = true;
    handleModeChange(next.kind);
    setPrompt(next.prompt);
    setRequoteState(null);
    if (next.target === "video") {
      const { video } = next;
      videoMediaEpochRef.current += 1;
      clearFrameSlot("start");
      clearFrameSlot("end");
      for (const item of videoReferenceImagesRef.current) {
        disposeSlotResources(item.id, item.previewUrl);
      }
      for (const item of [...referenceVideosRef.current, ...referenceAudiosRef.current]) {
        disposeSlotResources(item.id);
      }
      videoModelIdRef.current = video.model.id;
      videoModelRef.current = video.model;
      setVideoModelId(video.model.id);
      setVideoComposerMode(video.mode);
      setVideoAspectRatio(video.aspectRatio);
      setVideoDuration(video.duration);
      setVideoResolution(video.resolution);
      setVideoAudio(video.audio);
      commitStartFrame(video.startFrame);
      commitEndFrame(video.endFrame);
      commitVideoReferenceImages(() => video.referenceImages);
      commitReferenceVideos(() => video.referenceVideos);
      commitReferenceAudios(() => video.referenceAudios);
      return;
    }
    const { image } = next;
    imageMediaEpochRef.current += 1;
    for (const item of imageReferenceImagesRef.current) {
      disposeSlotResources(item.id, item.previewUrl);
    }
    imageModelIdRef.current = image.model.id;
    imageModelRef.current = image.model;
    longImageOptionsRef.current = image.longImageOptions;
    setImageModelId(image.model.id);
    setImageAspectRatio(image.aspectRatio);
    setImageSize(image.size);
    setImageQuality(image.quality);
    setImageCount(image.count);
    setImageBackground(image.background);
    setImageWidth(image.width);
    setImageHeight(image.height);
    setMidjourneyOptions(image.midjourneyOptions);
    setLongImageOptions(image.longImageOptions);
    commitImageReferenceImages(() => image.referenceImages);
    if (image.model.longImage) void verifyLongImageReferences(imageMediaEpochRef.current);
  };

  const verifyLongImageReferences = async (epoch: number) => {
    const pending = imageReferenceImagesRef.current.filter(
      (item) => item.uploadedUrl && !item.meta,
    );
    if (pending.length === 0) return;
    const pendingIds = new Set(pending.map((item) => item.id));
    commitImageReferenceImages((prev) =>
      prev.map((item) =>
        pendingIds.has(item.id) ? { ...item, probing: true, uploading: true } : item,
      ),
    );
    const verified = await Promise.all(
      pending.map(async (item) => {
        try {
          const response = await fetch(item.uploadedUrl ?? "");
          if (!response.ok) return null;
          const blob = await response.blob();
          const meta = await probeLocalImageMetadata(
            new File([blob], "reference", { type: blob.type }),
          );
          return klingLongImageReferenceIssue(meta) ? null : ([item.id, meta] as const);
        } catch {
          return null;
        }
      }),
    );
    if (!mountedRef.current || imageMediaEpochRef.current !== epoch) return;
    const metaById = new Map(verified.filter((entry) => entry !== null));
    commitImageReferenceImages((prev) =>
      prev.flatMap((item) => {
        if (!pendingIds.has(item.id)) return [item];
        const meta = metaById.get(item.id);
        return meta ? [{ ...item, meta, probing: false, uploading: false }] : [];
      }),
    );
    const dropped = pending.length - metaById.size;
    if (dropped > 0) {
      toast.info(
        isZh
          ? `${dropped} 张参考图无法用于 Kling 长图，已移除`
          : `Removed ${dropped} reference image(s) that Kling Long Image cannot use`,
      );
    }
  };

  const handleRemix = (task: StudioTask) => {
    if (submittingRef.current) {
      toast.info(isZh ? "正在提交，请稍候" : "Still submitting — try again in a moment");
      return;
    }
    const remix = resolveStudioRemix(task, { video: videoModels, image: imageModels });
    if (!remix) return;
    if (remix.type === "model-unavailable") {
      const label = resolveStudioModelDisplayName(task.providerModel);
      toast.error(
        isZh
          ? `${label} 已暂停使用，没有填入参数`
          : `${label} is paused, so its settings were not loaded`,
      );
      return;
    }
    if (remix.type === "template") {
      setSelectedDetail(null);
      setTemplateTask(task);
      setTemplateOpened(true);
      return;
    }

    const replacedMedia =
      remix.state.target === "video"
        ? [
            startFrameRef.current,
            endFrameRef.current,
            ...videoReferenceImagesRef.current,
            ...referenceVideosRef.current,
            ...referenceAudiosRef.current,
          ]
        : imageReferenceImagesRef.current;
    if (replacedMedia.some((item) => item?.uploading)) {
      toast.info(
        isZh
          ? "输入框里还有素材在上传，传完再填入同款"
          : "Wait for the uploads in the composer to finish, then try again",
      );
      return;
    }

    setSelectedDetail(null);
    const previous = captureComposer(remix.state.target);
    const ownerAtRemix = userId;
    applyComposer(remix.state);
    toast.success(isZh ? "已填入同款参数" : "Settings loaded", {
      duration: 8000,
      description:
        remix.omittedReferences > 0
          ? isZh
            ? `有 ${remix.omittedReferences} 个参考素材无法再次使用，需要重新添加`
            : `${remix.omittedReferences} reference file(s) could not be reused`
          : undefined,
      action: {
        label: isZh ? "撤销" : "Undo",
        onClick: () => {
          if (submittingRef.current || latestUserIdRef.current !== ownerAtRemix) return;
          applyComposer(previous);
        },
      },
    });
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLTextAreaElement>("[data-studio-prompt-input]");
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    });
  };

  const handleVideoComposerModeChange = useCallback(
    (nextMode: StudioVideoComposerMode) => {
      if (nextMode === videoComposerMode) return;
      const activeModel = videoModelRef.current;
      if (nextMode === "frames" && activeModel.supportsFramesMode) {
        if (
          !startFrameRef.current &&
          !endFrameRef.current &&
          videoReferenceImagesRef.current.length === 1
        ) {
          const sole = videoReferenceImagesRef.current[0];
          if (sole?.uploadedUrl && !sole.uploading && !sole.failed) {
            commitStartFrame({
              id: sole.id,
              previewUrl: sole.previewUrl,
              uploadedUrl: sole.uploadedUrl,
              uploading: false,
              meta: sole.meta,
            });
            commitVideoReferenceImages(() => []);
          }
        }
      } else if (
        nextMode === "reference" &&
        activeModel.supportsReferenceMode &&
        activeModel.maxReferenceImages > 0
      ) {
        const sole = startFrameRef.current;
        if (
          videoReferenceImagesRef.current.length === 0 &&
          sole?.uploadedUrl &&
          !sole.uploading &&
          !sole.failed &&
          !endFrameRef.current
        ) {
          commitVideoReferenceImages(() => [
            {
              id: sole.id,
              previewUrl: sole.previewUrl,
              uploadedUrl: sole.uploadedUrl,
              uploading: false,
              meta: sole.meta,
            },
          ]);
          commitStartFrame(null);
        }
      }
      setVideoComposerMode(nextMode);
    },
    [videoComposerMode, commitStartFrame, commitVideoReferenceImages],
  );

  const handlePickHistoryStartFrame = useCallback(
    (item: StudioGeneratedImageItem) => {
      if (!requireAuthOrGate()) return;
      startFrameTokenRef.current += 1;
      startFrameAbortRef.current?.abort();
      startFrameAbortRef.current = null;
      startFrameFileRef.current = null;
      revokeIfBlob(startFrameRef.current?.previewUrl);
      commitStartFrame({
        id: `hist-start-${item.mediaId}-${Date.now()}`,
        previewUrl: item.url,
        uploadedUrl: item.url,
        uploading: false,
        meta: buildStudioHistoryImageMeta(item),
      });
    },
    [requireAuthOrGate, commitStartFrame],
  );

  const handlePickHistoryEndFrame = useCallback(
    (item: StudioGeneratedImageItem) => {
      if (!requireAuthOrGate()) return;
      endFrameTokenRef.current += 1;
      endFrameAbortRef.current?.abort();
      endFrameAbortRef.current = null;
      endFrameFileRef.current = null;
      revokeIfBlob(endFrameRef.current?.previewUrl);
      commitEndFrame({
        id: `hist-end-${item.mediaId}-${Date.now()}`,
        previewUrl: item.url,
        uploadedUrl: item.url,
        uploading: false,
        meta: buildStudioHistoryImageMeta(item),
      });
    },
    [requireAuthOrGate, commitEndFrame],
  );

  const handlePickHistoryReferenceImages = useCallback(
    (items: StudioGeneratedImageItem[]) => {
      if (!requireAuthOrGate() || items.length === 0) return;
      const isVideoTarget = kind === "video";
      const listRef = isVideoTarget ? videoReferenceImagesRef : imageReferenceImagesRef;
      const commitList = isVideoTarget ? commitVideoReferenceImages : commitImageReferenceImages;
      const maxAllowed = isVideoTarget
        ? videoModelRef.current.maxReferenceImages
        : resolveStudioImageMaxReferenceImages(
            imageModelRef.current,
            longImageOptionsRef.current.skill,
          );
      const available = Math.max(0, maxAllowed - listRef.current.length);
      if (available <= 0) {
        toast.info(
          isZh
            ? `当前模型最多添加 ${maxAllowed} 张参考图`
            : `This model supports up to ${maxAllowed} reference images`,
        );
        return;
      }
      const nextItems: StudioReferenceItem[] = [];
      for (const item of items.slice(0, available)) {
        const meta = buildStudioHistoryImageMeta(item);
        if (!isVideoTarget && imageModelRef.current.longImage) {
          if (!meta || klingLongImageReferenceIssue(meta)) {
            toast.error(
              isZh
                ? "Kling 长图仅支持可校验尺寸的 JPG/PNG（边长 ≥300px，比例 2:5–5:2）"
                : "Kling Long Image requires verified JPG/PNG (≥300px, 2:5–5:2)",
            );
            continue;
          }
        }
        uploadSlotSeqRef.current += 1;
        nextItems.push({
          id: `hist-ref-${item.mediaId}-${uploadSlotSeqRef.current}`,
          previewUrl: item.url,
          uploadedUrl: item.url,
          uploading: false,
          failed: false,
          meta,
        });
      }
      if (nextItems.length > 0) {
        commitList((prev) => [...prev, ...nextItems]);
      }
    },
    [requireAuthOrGate, kind, commitVideoReferenceImages, commitImageReferenceImages, isZh],
  );

  const handleAnimateImage = useCallback(
    (_task: StudioTask, imageUrl: string) => {
      const supportsRef = (model: typeof videoModel) =>
        model.supportsReferenceMode && model.maxReferenceImages > 0;
      const supportsAnimate = (model: typeof videoModel) =>
        supportsRef(model) || model.supportsFramesMode;
      const currentAvailable = videoModels.find((m) => m.id === videoModelId) ?? null;
      const targetModel =
        currentAvailable && supportsAnimate(currentAvailable)
          ? currentAvailable
          : (videoModels.find((m) => supportsRef(m)) ??
            videoModels.find((m) => m.supportsFramesMode) ??
            null);

      if (!targetModel) {
        toast.error(
          isZh ? "当前没有支持图生视频的可用模型" : "No video model currently supports image input",
        );
        return;
      }

      composerTouchedRef.current = true;
      const switched = !currentAvailable || targetModel.id !== currentAvailable.id;
      handleModeChange("video");
      if (switched) {
        handleSelectVideoModel(targetModel.id);
      }

      if (supportsRef(targetModel)) {
        clearFrameSlot("start");
        clearFrameSlot("end");
        videoMediaEpochRef.current += 1;
        for (const item of referenceVideosRef.current) disposeSlotResources(item.id);
        for (const item of referenceAudiosRef.current) disposeSlotResources(item.id);
        commitReferenceVideos(() => []);
        commitReferenceAudios(() => []);
        setVideoComposerMode("reference");
        for (const item of videoReferenceImagesRef.current) {
          disposeSlotResources(item.id, item.previewUrl);
        }
        commitVideoReferenceImages(() => [
          {
            id: `from-img-${Date.now()}`,
            previewUrl: imageUrl,
            uploadedUrl: imageUrl,
            uploading: false,
          },
        ]);
        const frameControlLabel = targetModel.supportsStartEndFrames
          ? isZh
            ? "首尾帧"
            : "Frames"
          : isZh
            ? "首帧"
            : "1st Frame";
        toast.info(
          targetModel.supportsFramesMode
            ? switched
              ? isZh
                ? `已切换至 ${targetModel.shortName} 并加入参考图（可点下方「${frameControlLabel}」转为首帧）`
                : `Switched to ${targetModel.shortName} and added as reference (tap ${frameControlLabel} to use as start frame)`
              : isZh
                ? `已将图片加入视频参考图（可点下方「${frameControlLabel}」一键转为首帧）`
                : `Added image as video reference (tap ${frameControlLabel} below to use as start frame)`
            : switched
              ? isZh
                ? `已切换至 ${targetModel.shortName} 并加入参考图`
                : `Switched to ${targetModel.shortName} and added as reference`
              : isZh
                ? "已将图片加入视频参考图"
                : "Added image as video reference",
        );
      } else {
        clearFrameSlot("end");
        setVideoComposerMode("frames");
        startFrameTokenRef.current += 1;
        startFrameAbortRef.current?.abort();
        startFrameAbortRef.current = null;
        startFrameFileRef.current = null;
        revokeIfBlob(startFrameRef.current?.previewUrl);
        commitStartFrame({
          id: `from-img-${Date.now()}`,
          previewUrl: imageUrl,
          uploadedUrl: imageUrl,
          uploading: false,
        });
        toast.info(
          switched
            ? isZh
              ? `已切换至支持首帧的 ${targetModel.shortName} 并设为首帧`
              : `Switched to ${targetModel.shortName} and set image as start frame`
            : isZh
              ? "已将成图设为视频首帧，输入镜头运动即可生成视频"
              : "Set image as start frame — describe the motion to animate",
        );
      }
      requestAnimationFrame(() => {
        document.querySelector<HTMLTextAreaElement>("[data-studio-prompt-input]")?.focus();
      });
    },
    [
      videoModels,
      videoModelId,
      handleSelectVideoModel,
      clearFrameSlot,
      commitStartFrame,
      disposeSlotResources,
      commitVideoReferenceImages,
      commitReferenceVideos,
      commitReferenceAudios,
      handleModeChange,
      isZh,
    ],
  );

  const handleUpscaleImage = useCallback(
    async (task: StudioTask, mediaIndex = 0) => {
      if (!requireAuthOrGate()) return;
      const ownerAtStart = confirmedUserId ?? userId;
      if (!ownerAtStart) return;
      const storeUserAtStart = getCurrentUserId();
      const ownerSignal = getStudioOwnerSignal(ownerAtStart);
      const target = task.results?.[mediaIndex] ?? task.results?.[0];
      if (target?.mediaType !== "image" || busyTasksRef.current.has(task.id)) return;
      if (offerAiSource()) return;
      const identity = `upscale:${task.id}:${target.mediaId}:x2`;
      let idempotencyKey: string | undefined;
      markTaskBusy(task.id, true);
      try {
        let approvedMicroUsd = getUpscaleQuoteMicroUsd(task, mediaIndex);
        if (billingEnabled && (approvedMicroUsd === null || approvedMicroUsd <= 0)) {
          const dimCacheKey = `${ownerAtStart}::${target.mediaId}`;
          let dims = probedDimensionsRef.current.get(dimCacheKey);
          if (!dims) {
            try {
              dims = await probeImageUrlDimensions(target.url);
              if (isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) {
                probedDimensionsRef.current.set(dimCacheKey, dims);
              }
            } catch {
              dims = undefined;
            }
          }
          if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
          if (dims) {
            approvedMicroUsd = quoteUpscaleMicroUsd(
              { inputWidth: dims.width, inputHeight: dims.height, factor: "x2" },
              quoteRuntime,
            ).microUsd;
          }
        }
        if (billingEnabled && (approvedMicroUsd === null || approvedMicroUsd <= 0)) {
          toast.error(
            isZh
              ? "无法获取原图尺寸，暂时不能确认 2× 放大价格"
              : "Image dimensions unavailable — cannot confirm 2× upscale price",
          );
          return;
        }
        idempotencyKey =
          billingEnabled && approvedMicroUsd === null
            ? undefined
            : submissionTrackerRef.current.begin(identity, approvedMicroUsd ?? 0);
        const uploadCacheKey = `${ownerAtStart}::${target.url}`;
        let imageUrl = isReusableBerryonMediaUrl(target.url)
          ? target.url
          : preparedUploadCacheRef.current.get(uploadCacheKey);
        if (!imageUrl) {
          imageUrl = await ensureMarketingUploadUrl(target.url, ownerAtStart);
          if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
          preparedUploadCacheRef.current.set(uploadCacheKey, imageUrl);
        }
        if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
        await submitGenerationCommand(async (headers) => {
          const acct = resolveStudioAccountRequest(ownerAtStart, storeUserAtStart, ownerSignal);
          return unwrap(
            quietApi.api["marketing-tools"].upscale.$post(
              {
                json: {
                  toolSlug: "ai-image-upscaler",
                  imageUrl,
                  upscaleFactor: "x2",
                  ...(billingEnabled && approvedMicroUsd !== null ? { approvedMicroUsd } : {}),
                },
              },
              { headers: { ...headers, ...acct.headers }, init: acct.init },
            ),
          );
        }, idempotencyKey);
        if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
        if (idempotencyKey) {
          submissionTrackerRef.current.finish(identity, idempotencyKey);
        }
        toast.success(isZh ? "已提交 2× 高清放大任务" : "2× upscale submitted");
        await invalidateHistory();
      } catch (error) {
        if (
          isAbortUploadError(error) ||
          !isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)
        ) {
          return;
        }
        const need = explainAiNeed(error);
        if (need) {
          if (idempotencyKey && need !== "cloudUnreachable") {
            submissionTrackerRef.current.finish(identity, idempotencyKey);
          }
          return;
        }
        if (
          error instanceof ApiError &&
          idempotencyKey &&
          typeof error.status === "number" &&
          error.status >= 400 &&
          error.status < 500 &&
          error.status !== 408 &&
          error.status !== 429
        ) {
          submissionTrackerRef.current.finish(identity, idempotencyKey);
        }
        if (error instanceof ApiError && error.code === "INSUFFICIENT_BALANCE") {
          toast.error(isZh ? "余额不足，请先充值" : "Insufficient balance");
          openRecharge();
        } else if (error instanceof ApiError && error.code === "QUOTE_CHANGED") {
          void refreshWebPricingTariffs({ force: true });
          toast.info(
            isZh
              ? "放大实时报价已更新，请查看按钮上的最新价格后重试"
              : "Live upscale price updated — review the price and try again",
          );
        } else {
          toast.error(getErrorMessage(error, isZh ? "放大失败" : "Upscale failed"));
        }
      } finally {
        if (mountedRef.current) markTaskBusy(task.id, false);
        else busyTasksRef.current.delete(task.id);
      }
    },
    [
      requireAuthOrGate,
      confirmedUserId,
      userId,
      getStudioOwnerSignal,
      isStudioOwnerLive,
      getUpscaleQuoteMicroUsd,
      billingEnabled,
      quoteRuntime,
      markTaskBusy,
      resolveStudioAccountRequest,
      isZh,
      invalidateHistory,
      openRecharge,
    ],
  );

  const handleOpenCanvas = useCallback(
    async (task: StudioTask, mediaId: string, target: StudioCanvasTarget) => {
      const ownerAtStart = confirmedUserId ?? userId;
      if (!ownerAtStart) return;
      const storeUserAtStart = getCurrentUserId();
      const ownerSignal = getStudioOwnerSignal(ownerAtStart);
      if (busyTasksRef.current.has(task.id)) return;
      markTaskBusy(task.id, true);
      try {
        const { createStudioFlowDocument } =
          target === "video" ? await import("./studio-flow-document") : {};
        const acct = resolveStudioAccountRequest(ownerAtStart, storeUserAtStart, ownerSignal);
        const options = { headers: acct.headers, init: acct.init };
        let destination: string;
        if (createStudioFlowDocument) {
          const title = resolveStudioOriginTitle(null, task.type, locale);
          const canvasData = createStudioFlowDocument(task, mediaId, title);
          if (!canvasData) throw new Error();
          const name = canvasData.nodes[0]?.title.slice(0, 50) || title;
          const project = await unwrap(
            quietApi.api.projects.$post({ json: { name, isPublic: false, canvasData } }, options),
          );
          destination = getNodeFlowRoute(project.id);
        } else {
          const result = await unwrap(
            quietApi.api["marketing-tools"].continue.$post(
              { json: { taskId: task.id, mediaId } },
              options,
            ),
          );
          destination = result.canvasUrl;
        }
        if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
        navigate(destination, { state: { projectName: getStudioTaskPrompt(task) } });
      } catch (error) {
        if (
          isAbortUploadError(error) ||
          !isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)
        ) {
          return;
        }
        toast.error(getErrorMessage(error, isZh ? "打开画布失败" : "Unable to open in canvas"));
      } finally {
        if (mountedRef.current) markTaskBusy(task.id, false);
        else busyTasksRef.current.delete(task.id);
      }
    },
    [
      confirmedUserId,
      userId,
      getStudioOwnerSignal,
      isStudioOwnerLive,
      markTaskBusy,
      resolveStudioAccountRequest,
      navigate,
      isZh,
      locale,
    ],
  );

  const handleDownload = useCallback(
    async (task: StudioTask, mediaIndex = 0) => {
      const target = task.results?.[mediaIndex] ?? task.results?.[0];
      if (!target) return;
      const suffix = fileExtensionForUrl(target.url, target.mediaType);
      const fileLabel =
        (task.results?.length ?? 0) > 1
          ? `berryon-${target.mediaId}-${mediaIndex + 1}.${suffix}`
          : `berryon-${target.mediaId}.${suffix}`;
      const result = await downloadFile(target.url, fileLabel);
      if (!result.success) {
        toast.error(isZh ? "下载失败，请稍后重试" : "Download failed");
      }
    },
    [isZh],
  );

  const handleDownloadAll = useCallback(
    async (task: StudioTask) => {
      const items = task.results ?? [];
      if (items.length === 0) return;
      const files = items.map((target, idx) => ({
        url: target.url,
        fileName: `berryon-${target.mediaId}-${idx + 1}.${fileExtensionForUrl(target.url, target.mediaType)}`,
      }));
      const result = await downloadFilesAsZip(files, `berryon-${task.id.slice(0, 8)}-batch.zip`);
      if (!result.success) {
        toast.error(isZh ? "打包下载失败，请稍后重试" : "ZIP download failed — please try again");
      } else if (result.failedCount > 0) {
        toast.warning(
          isZh
            ? `已打包下载，但有 ${result.failedCount} 张未能读取`
            : `ZIP ready — ${result.failedCount} file(s) could not be fetched`,
        );
      } else {
        toast.success(
          isZh
            ? `已打包下载全部 ${items.length} 张成图`
            : `Downloaded ZIP with all ${items.length} images`,
        );
      }
    },
    [isZh],
  );

  const handleCancel = useCallback(
    async (taskId: string) => {
      const ownerAtStart = confirmedUserId ?? userId;
      if (!ownerAtStart) return;
      const storeUserAtStart = getCurrentUserId();
      const ownerSignal = getStudioOwnerSignal(ownerAtStart);
      if (busyTasksRef.current.has(taskId)) return;
      markTaskBusy(taskId, true);
      try {
        const acct = resolveStudioAccountRequest(ownerAtStart, storeUserAtStart, ownerSignal);
        await unwrap(
          quietApi.api["generation-tasks"].cancel.$post(
            { json: { taskIds: [taskId] } },
            { headers: acct.headers, init: acct.init },
          ),
        );
        if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
        toast.info(isZh ? "已取消生成任务" : "Generation cancelled");
        await invalidateHistory();
      } catch (error) {
        if (
          isAbortUploadError(error) ||
          !isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)
        ) {
          return;
        }
        toast.error(getErrorMessage(error, isZh ? "取消失败" : "Cancel failed"));
      } finally {
        if (mountedRef.current) markTaskBusy(taskId, false);
        else busyTasksRef.current.delete(taskId);
      }
    },
    [
      confirmedUserId,
      userId,
      getStudioOwnerSignal,
      isStudioOwnerLive,
      markTaskBusy,
      resolveStudioAccountRequest,
      isZh,
      invalidateHistory,
    ],
  );

  const hasComposerMedia = Boolean(
    startFrame ||
      endFrame ||
      videoReferenceImages.length ||
      imageReferenceImages.length ||
      referenceVideos.length ||
      referenceAudios.length,
  );
  const reviewPriceRef = useRef((_task: StudioTask): boolean => false);
  reviewPriceRef.current = (task) => {
    if (getStudioRemixKind(task) !== "composer") return false;
    const message = i18n.t("common:errors.priceChanged");
    if (prompt.trim() || hasComposerMedia) {
      toast.info(message, {
        action: {
          label: isZh ? "填入参数" : "Load settings",
          onClick: () => handleRemix(task),
        },
      });
      return true;
    }
    handleRemix(task);
    toast.info(message);
    return true;
  };

  const handleRetry = useCallback(
    async (task: StudioTask) => {
      const taskId = task.id;
      const ownerAtStart = confirmedUserId ?? userId;
      if (!ownerAtStart) return;
      const storeUserAtStart = getCurrentUserId();
      const ownerSignal = getStudioOwnerSignal(ownerAtStart);
      if (busyTasksRef.current.has(taskId) || offerAiSource()) return;
      const retryRequestId = crypto.randomUUID();
      markTaskBusy(taskId, true);
      try {
        await submitGenerationCommand(async (headers) => {
          const acct = resolveStudioAccountRequest(ownerAtStart, storeUserAtStart, ownerSignal);
          return unwrap(
            quietApi.api["generation-tasks"].retry.$post(
              { json: { taskIds: [taskId], requestId: retryRequestId } },
              { headers: { ...acct.headers, ...headers }, init: acct.init },
            ),
          );
        });
        if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
        toast.success(isZh ? "已重新提交生成任务" : "Task resubmitted");
        await invalidateHistory();
      } catch (error) {
        if (
          isAbortUploadError(error) ||
          !isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)
        ) {
          return;
        }
        if (explainAiNeed(error)) return;
        const priceChanged = error instanceof ApiError && error.code === "QUOTE_CHANGED";
        if (priceChanged && isDesktopCloud() && reviewPriceRef.current(task)) return;
        if (error instanceof ApiError && error.code === "INSUFFICIENT_BALANCE") {
          toast.error(isZh ? "余额不足，请先充值" : "Insufficient balance");
          openRecharge();
        } else {
          toast.error(getErrorMessage(error, isZh ? "重试失败" : "Retry failed"));
        }
      } finally {
        if (mountedRef.current) markTaskBusy(taskId, false);
        else busyTasksRef.current.delete(taskId);
      }
    },
    [
      confirmedUserId,
      userId,
      getStudioOwnerSignal,
      isStudioOwnerLive,
      markTaskBusy,
      resolveStudioAccountRequest,
      isZh,
      invalidateHistory,
      openRecharge,
    ],
  );

  const handleDelete = useCallback(
    async (taskId: string) => {
      const ownerAtStart = confirmedUserId ?? userId;
      if (!ownerAtStart) return;
      const storeUserAtStart = getCurrentUserId();
      const ownerSignal = getStudioOwnerSignal(ownerAtStart);
      if (busyTasksRef.current.has(taskId)) return;
      markTaskBusy(taskId, true);
      try {
        const acct = resolveStudioAccountRequest(ownerAtStart, storeUserAtStart, ownerSignal);
        await unwrap(
          quietApi.api["generation-tasks"].delete.$post(
            { json: { taskIds: [taskId] } },
            { headers: acct.headers, init: acct.init },
          ),
        );
        if (!isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)) return;
        setSelectedDetail((curr) => (curr?.taskId === taskId ? null : curr));
        toast.success(isZh ? "已删除生成记录" : "Generation deleted");
        await invalidateHistory();
      } catch (error) {
        if (
          isAbortUploadError(error) ||
          !isStudioOwnerLive(ownerAtStart, storeUserAtStart, ownerSignal)
        ) {
          return;
        }
        toast.error(getErrorMessage(error, isZh ? "删除失败" : "Delete failed"));
      } finally {
        if (mountedRef.current) markTaskBusy(taskId, false);
        else busyTasksRef.current.delete(taskId);
      }
    },
    [
      confirmedUserId,
      userId,
      getStudioOwnerSignal,
      isStudioOwnerLive,
      markTaskBusy,
      resolveStudioAccountRequest,
      isZh,
      invalidateHistory,
    ],
  );

  const markComposerTouched = () => {
    composerTouchedRef.current = true;
  };
  const agentComposer = useStudioAgentComposer({
    prompt,
    ownerId: userId,
    onRequireAuth: requireAuthOrGate,
    onSubmitted: () => {
      setPrompt("");
      clearStudioDraft();
    },
  });
  const keyAccess = useStudioKeyAccess(isAuthenticated);
  const keyNotice = resolveStudioKeyNotice(
    keyAccess,
    kind === "video" ? videoModel.id : imageModel.id,
    locale,
  );

  const applyStarter = (starter: StudioStarter) => {
    const { kind: starterKind, modelId } = starter;
    if (modelId && starterKind !== "agent") {
      const models = starterKind === "video" ? videoModels : imageModels;
      if (!models.some((model) => model.id === modelId)) {
        const label = resolveStudioModelDisplayName(modelId);
        toast.error(
          isZh
            ? `${label} 当前已暂停，请选择其他模型`
            : `${label} is paused. Choose another model to continue`,
        );
        return;
      }
      if (starterKind === "video") handleSelectVideoModel(modelId);
      else handleSelectImageModel(modelId);
    }
    composerTouchedRef.current = true;
    handleModeChange(starter.kind);
    setPrompt(starter.prompt[locale]);
    requestAnimationFrame(() => {
      document.querySelector<HTMLTextAreaElement>("[data-studio-prompt-input]")?.focus();
    });
  };

  return (
    <div data-studio-page className="relative flex min-h-full flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-[1464px] flex-1 flex-col px-3 pb-16 pt-2 sm:px-6 lg:px-8 lg:pt-4">
        <h1 className="sr-only">{isZh ? "创作台" : "Studio"}</h1>
        {intro}
        {allTasks.length > 0 ? (
          <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <StudioTabs
              label={isZh ? "筛选作品" : "Filter work"}
              tabs={FILTER_OPTIONS.map((option) => ({
                id: option.id,
                label: isZh ? option.labelZh : option.labelEn,
              }))}
              value={filter}
              onChange={setFilter}
            />
            <StudioSearchField
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder={isZh ? "搜索作品" : "Search your work"}
              clearLabel={isZh ? "清空搜索" : "Clear search"}
              className="w-full sm:w-60"
            />
          </header>
        ) : null}

        {showAuthGate && !isAuthenticated ? (
          <div
            data-studio-auth-gate
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/[0.07] px-4 py-3"
          >
            <p className="text-[13px] text-foreground">
              {isZh
                ? "登录后就能生成，写好的内容和参数会保留。"
                : "Sign in to generate. Your prompt and settings are kept."}
            </p>
            <div className="flex items-center gap-2">
              <Button asChild size="sm" className="h-8 rounded-full px-3.5 text-xs">
                <Link to={ROUTES.LOGIN} state={{ from: location }}>
                  {isZh ? "立即登录" : "Sign in"}
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 rounded-full text-xs"
                onClick={() => setShowAuthGate(false)}
              >
                {isZh ? "稍后" : "Dismiss"}
              </Button>
            </div>
          </div>
        ) : null}

        {isSessionPending || (isAuthenticated && history.isPending) ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 xl:gap-4">
            {["sk-1", "sk-2", "sk-3", "sk-4"].map((slot) => (
              <div
                key={slot}
                className="aspect-[3/4] animate-pulse rounded-xl bg-white/[0.045] motion-reduce:animate-none"
              />
            ))}
          </div>
        ) : groupedTasks.length > 0 ? (
          <div className="space-y-8">
            {groupedTasks.map(({ bucket, tasks }) => (
              <section key={bucket} className="space-y-3">
                <h2 className="text-[13px] font-medium text-muted-foreground">
                  {DATE_LABELS[bucket][locale]}
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 xl:gap-4">
                  {tasks.map((task) => (
                    <StudioGenerationCard
                      key={task.id}
                      task={task}
                      locale={locale}
                      busy={busyTaskIds.has(task.id)}
                      onOpenDetail={(item, index = 0) =>
                        setSelectedDetail({ taskId: item.id, index })
                      }
                      onRemix={handleRemix}
                      onAnimateImage={handleAnimateImage}
                      onDownload={(item, index = 0) => void handleDownload(item, index)}
                      onCancel={(id) => void handleCancel(id)}
                      onRetry={(item) => void handleRetry(item)}
                      onDelete={(id) => setPendingDeleteTaskId(id)}
                    />
                  ))}
                </div>
              </section>
            ))}

            {history.hasNextPage ? (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={history.isFetchingNextPage}
                  onClick={() => void history.fetchNextPage()}
                  className="h-9 rounded-full px-5 text-xs"
                >
                  {history.isFetchingNextPage ? (
                    <SpinnerGap className="size-3.5 animate-spin" />
                  ) : null}
                  {isZh ? "加载更多" : "Load more"}
                </Button>
              </div>
            ) : null}
          </div>
        ) : isAuthenticated && (searchQuery.trim() !== "" || filter !== "all") ? (
          <StudioEmptyState
            locale={locale}
            onResetFilters={() => {
              setFilter("all");
              setSearchQuery("");
            }}
          />
        ) : (
          <Welcome locale={locale} onApplyStarter={applyStarter} />
        )}
      </div>

      <div
        className="contents"
        onChangeCapture={markComposerTouched}
        onClickCapture={markComposerTouched}
        onDropCapture={markComposerTouched}
      >
        {agentMode ? (
          <StudioAgentDock
            locale={locale}
            modes={modes}
            onModeChange={handleModeChange}
            prompt={prompt}
            onPromptChange={setPrompt}
            composer={agentComposer}
            keyMissing={keyAccess?.chat === false}
          />
        ) : (
          <StudioComposerDock
            locale={locale}
            kind={kind}
            modes={modes}
            onModeChange={handleModeChange}
            keyNotice={keyNotice}
            lockedModels={keyAccess?.lockedModels}
            prompt={prompt}
            onPromptChange={setPrompt}
            videoModels={videoModels}
            imageModels={imageModels}
            videoModel={videoModel}
            onSelectVideoModel={handleSelectVideoModel}
            imageModel={imageModel}
            onSelectImageModel={handleSelectImageModel}
            videoComposerMode={videoComposerMode}
            onVideoComposerModeChange={handleVideoComposerModeChange}
            videoAspectRatio={videoAspectRatio}
            onVideoAspectRatioChange={setVideoAspectRatio}
            videoDuration={videoDuration}
            onVideoDurationChange={setVideoDuration}
            videoResolution={videoResolution}
            onVideoResolutionChange={setVideoResolution}
            videoAudio={videoAudio}
            onVideoAudioChange={setVideoAudio}
            startFrame={startFrame}
            endFrame={endFrame}
            onPickStartFrame={(file) => void handlePickStartFrame(file)}
            onRemoveStartFrame={handleRemoveStartFrame}
            onRetryStartFrame={handleRetryStartFrame}
            onPickEndFrame={(file) => void handlePickEndFrame(file)}
            onRemoveEndFrame={handleRemoveEndFrame}
            onRetryEndFrame={handleRetryEndFrame}
            onSwapFrames={handleSwapFrames}
            imageAspectRatio={imageAspectRatio}
            onImageAspectRatioChange={handleImageAspectRatioChange}
            imageSize={effectiveImageSize}
            onImageSizeChange={handleImageSizeChange}
            imageQuality={imageQuality}
            onImageQualityChange={setImageQuality}
            imageCount={imageCount}
            onImageCountChange={setImageCount}
            imageBackground={imageBackground}
            onImageBackgroundChange={setImageBackground}
            imageWidth={imageWidth}
            imageHeight={imageHeight}
            onImageDimensionsChange={(w, h) => {
              setImageWidth(w);
              setImageHeight(h);
            }}
            midjourneyOptions={midjourneyOptions}
            onMidjourneyOptionsChange={(next) =>
              setMidjourneyOptions(sanitizeMidjourneyOptions(imageModel, next))
            }
            longImageOptions={longImageOptions}
            onLongImageOptionsChange={handleLongImageOptionsChange}
            referenceImages={activeReferenceImages}
            onPickReferenceImage={(files) => void handlePickReferenceImages(files)}
            onRemoveReferenceImage={handleRemoveReferenceImage}
            onRetryReferenceImage={handleRetryReferenceImage}
            referenceVideos={referenceVideos}
            onPickReferenceVideos={(files) => void handlePickReferenceMedia(files, "video")}
            onRemoveReferenceVideo={handleRemoveReferenceVideo}
            onRetryReferenceVideo={handleRetryReferenceVideo}
            referenceAudios={referenceAudios}
            onPickReferenceAudios={(files) => void handlePickReferenceMedia(files, "audio")}
            onRemoveReferenceAudio={handleRemoveReferenceAudio}
            onRetryReferenceAudio={handleRetryReferenceAudio}
            historyImages={historyImages}
            hasMoreHistory={Boolean(history.hasNextPage)}
            loadingMoreHistory={history.isFetchingNextPage}
            onLoadMoreHistory={handleLoadMoreHistory}
            onPickHistoryReferenceImages={handlePickHistoryReferenceImages}
            onPickHistoryStartFrame={handlePickHistoryStartFrame}
            onPickHistoryEndFrame={handlePickHistoryEndFrame}
            videoReferenceCountForQuote={composition.videoReferenceCountForQuote}
            referenceVideoSecondsForQuote={composition.referenceVideoSecondsForQuote}
            quoteMicroUsd={composition.quoteMicroUsd}
            requote={activeRequote}
            quoteRuntime={quoteRuntime}
            blockingMessage={composition.blockingIssue?.[locale] ?? null}
            showBlockingHint={showBlockingHint}
            promptMaxChars={composition.promptMaxChars}
            measuredPromptLength={composition.measuredPromptLength}
            isUploading={isUploadingMedia}
            billingEnabled={billingEnabled}
            onRefreshPrice={() => void refreshWebPricingTariffs({ force: true })}
            submitting={submitting}
            isAuthenticated={isAuthenticated}
            onSubmit={() => void handleSubmit()}
          />
        )}
      </div>

      <StudioDetailDialog
        key={selectedTask ? `${selectedTask.id}:${selectedDetail?.index ?? 0}` : "closed"}
        task={selectedTask}
        initialIndex={selectedDetail?.index ?? 0}
        locale={locale}
        busy={Boolean(selectedTask && busyTaskIds.has(selectedTask.id))}
        billingEnabled={billingEnabled}
        mediaFacts={allMediaFacts}
        videoModels={videoModels}
        getUpscaleMicroUsd={getUpscaleQuoteMicroUsd}
        onClose={() => setSelectedDetail(null)}
        onRemix={handleRemix}
        onAnimateImage={handleAnimateImage}
        onUpscaleImage={(task, index) => void handleUpscaleImage(task, index)}
        onOpenCanvas={(task, mediaId, target) => void handleOpenCanvas(task, mediaId, target)}
        onDownload={(task, index) => void handleDownload(task, index)}
        onDownloadAll={(task) => void handleDownloadAll(task)}
        onDelete={(id) => setPendingDeleteTaskId(id)}
      />

      {TemplateDialog && templateOpened ? (
        <Suspense fallback={null}>
          <TemplateDialog
            task={templateTask}
            locale={locale}
            userId={userId}
            onSubmitted={() => setTemplateTask(null)}
            onClose={() => setTemplateTask(null)}
            onRestoreFocus={focusStudioCard}
          />
        </Suspense>
      ) : null}

      <AlertDialog
        open={Boolean(pendingDeleteTaskId)}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteTaskId(null);
        }}
      >
        <AlertDialogContent className="border-white/12 bg-[#1f1f24] text-foreground">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isZh ? "确认删除这条生成记录？" : "Delete this generation?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isZh
                ? "删除后将无法在创作台中恢复该作品记录。"
                : "This removes the generation record from your studio history."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{isZh ? "取消" : "Cancel"}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 text-white hover:bg-rose-500"
              onClick={() => {
                const id = pendingDeleteTaskId;
                setPendingDeleteTaskId(null);
                if (id) void handleDelete(id);
              }}
            >
              {isZh ? "确认删除" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
