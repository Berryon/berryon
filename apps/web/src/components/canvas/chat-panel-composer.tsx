import { UploadSimpleIcon } from "@phosphor-icons/react";
import { isAgentEffectSkillId, MUSE_VIDEO_2_MODEL_ID, styleSkillInputs } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import {
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useValue } from "tldraw";
import { agentEventKeys } from "@/hooks/use-agent-events";
import { useAssetList } from "@/hooks/use-assets";
import { deriveMentionItemsFromRefs } from "@/hooks/use-mention-items";
import { useAgentAppendCoordinator } from "@/lib/agent/use-agent-append-coordinator";
import { useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { readGenerationBinding } from "@/lib/generation-binding";
import { getVideoInputReferenceLimit } from "@/lib/generation-params";
import type { ImageMeta } from "@/lib/image-assets";
import { normalizeImageFile } from "@/lib/image-upload-file";
import {
  discardPendingGenerationDraft,
  readPendingGenerationDraft,
} from "@/lib/pending-generation-draft-storage";
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";
import { cn } from "@/lib/utils";
import {
  hasAvailableVideoModelSelection,
  useFreshVideoModelConfig,
} from "@/lib/video-model-catalog";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import {
  selectPollableGenerationTaskIds,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { useMoodboardStore } from "@/stores/use-moodboard-store";
import { useAgentVideoModelCatalogSync } from "@/stores/video-model-catalog-sync";
import { AgentAppendQueueDock } from "./agent-append-queue-dock";
import type { AppendInspiration } from "./agent-inspiration";
import { useHomeGenerationDraft } from "./auto-generate-on-mount";
import { ComposerControlRow } from "./chat-composer-controls";
import {
  hasComposerContent,
  type SerializedComposerDocument,
  serializeComposerDocument,
} from "./chat-composer-document";
import { ChatComposerEditor, type ChatComposerEditorHandle } from "./chat-composer-editor";
import { type ComposerSubmitIntent, canClearCapturedDraft } from "./chat-composer-intent";
import { ComposerReferenceChip } from "./chat-composer-reference-node";
import {
  addReferenceImages,
  getCanvasReferenceImage,
  getCanvasReferenceImages,
  getPendingCanvasReferences,
  getSelectedCanvasReferenceImages,
  MAX_AGENT_REFERENCE_IMAGES,
} from "./chat-composer-references";
import { extractGenerationPrompt } from "./chat-generation-prompt";
import { getChatModePlaceholderKey } from "./chat-mode-content";
import type { CategorizedMentionItem } from "./mention-list";
import type { RefImage } from "./reference-image-row";
import { createUploadingReferenceImage, uploadReferenceImageFile } from "./reference-image-upload";
import { resolveSketchComposerReferences } from "./sketch-composer-references";
import { SkillPicker } from "./skill-picker";
import { useChatDirectGenerationSend } from "./use-chat-direct-generation-send";
import { useComposerPinBridge } from "./use-composer-pin-bridge";

const EMPTY_DOCUMENT: SerializedComposerDocument = {
  content: [],
  text: "",
  references: [],
  pins: [],
  editorJson: { type: "doc", content: [{ type: "paragraph" }] },
};

function isFileDrag(types: readonly string[]) {
  return types.includes("Files");
}

function getChatDraftStorageKey(projectId: string | null) {
  return projectId ? `berryon-chat-draft:${projectId}` : null;
}

export function ChatPanelComposer({
  directionRef,
  disabled = false,
  onInitialDraftHandled,
  accessory,
}: {
  directionRef?: Ref<AppendInspiration>;
  disabled?: boolean;
  onInitialDraftHandled?: () => void;
  /** Project-level generation context shown beside the skill picker, e.g. the brand kit. */
  accessory?: ReactNode;
}) {
  const { data: session, isPending: isSessionPending } = useSession();
  const canvasEditor = useAgentStore((state) => state.editorRef);
  const composerDraft = useAgentStore((state) => state.composerDraft);
  const pendingReferenceIds = useAgentStore((state) => state.pendingComposerReferences);
  const pendingComposerSkill = useAgentStore((state) => state.pendingComposerSkill);
  const requestComposerSkill = useAgentStore((state) => state.requestComposerSkill);
  const isWorking = useAgentStore((state) => state.isWorking);
  usePricingTariffVersion();
  useAgentVideoModelCatalogSync();
  const selectedShapeInfo = useAgentStore((state) => state.selectedShapeInfo);
  const setComposerDraft = useAgentStore((state) => state.setComposerDraft);
  const projectId = useAIStore((state) => state.projectId);
  const enterPickRefImageModeForGeneration = useAIStore(
    (state) => state.enterPickRefImageModeForGeneration,
  );
  const activeMoodboardId = useMoodboardStore((state) =>
    projectId ? (state.activeByProject[projectId] ?? null) : null,
  );
  const chatComposerMode = useAgentStore((s) => s.chatComposerMode);
  const chatAutoModel = useAgentStore((s) => s.chatAutoModel);
  const chatVideoModels = useAgentStore((s) => s.chatVideoModels);
  const directImageModel = useAgentStore((s) => s.directImageModel);
  const directLongImageSkill = useAgentStore((s) => s.directLongImageSkill);
  const storedDirectVideoModel = useAgentStore((s) => s.directVideoModel);
  const directVideoModel = useFreshVideoModelConfig(storedDirectVideoModel);
  const directVideoInputMode = useAgentStore((s) => s.directVideoInputMode);
  const selectionLimit =
    chatComposerMode === "generate-video" && directVideoModel.id === MUSE_VIDEO_2_MODEL_ID
      ? getVideoInputReferenceLimit(directVideoModel, directVideoInputMode ?? "reference")
      : MAX_AGENT_REFERENCE_IMAGES;
  const unavailableVideoSelection =
    chatComposerMode === "agent" &&
    !chatAutoModel &&
    !hasAvailableVideoModelSelection(chatVideoModels);
  const referenceLimit =
    chatComposerMode === "generate-image"
      ? directImageModel.longImage
        ? directLongImageSkill === "webpage"
          ? 2
          : 3
        : (directImageModel.maxReferenceImages ?? MAX_AGENT_REFERENCE_IMAGES)
      : selectionLimit;
  const [document, setDocument] = useState(EMPTY_DOCUMENT);
  const composerEditorRef = useRef<ChatComposerEditorHandle>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const referenceDragDepthRef = useRef(0);
  const captureCanvasSelectionRef = useRef(true);
  const lastPendingSelectionKeyRef = useRef<string | null>(null);
  const [pendingReferences, setPendingReferences] = useState<RefImage[]>([]);
  const [isReferenceDragActive, setIsReferenceDragActive] = useState(false);
  const skillOpener = useRef<HTMLButtonElement | null>(null);
  const composerShellRef = useRef<HTMLFieldSetElement | null>(null);
  const skillAnchorRef = useRef<HTMLElement | null>(null);
  const [skillPickerOpen, setSkillPickerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const draftRevisionRef = useRef(0);
  const captureSequenceRef = useRef(0);
  const restoredStorageRef = useRef(false);
  const queryClient = useQueryClient();
  const { t } = useTranslation("canvas");
  const draftStorageKey = useMemo(() => getChatDraftStorageKey(projectId), [projectId]);
  const appendCoordinator = useAgentAppendCoordinator({
    userId: session?.user.id ?? null,
    projectId,
    editor: canvasEditor,
    enabled: !disabled && !isSessionPending && !!session?.user.id && chatComposerMode === "agent",
  });
  const pinSubmitRef = useRef<(() => void) | undefined>(undefined);
  useComposerPinBridge(composerEditorRef, document.pins, chatComposerMode === "agent", () =>
    pinSubmitRef.current?.(),
  );
  const selectedCanvasReferences = useValue(
    "agent composer selected references",
    () => (canvasEditor ? getSelectedCanvasReferenceImages(canvasEditor, selectionLimit) : []),
    [canvasEditor, selectionLimit],
  );
  const canvasReferenceImages = useValue(
    "agent composer mention candidates",
    () => (canvasEditor ? getCanvasReferenceImages(canvasEditor) : []),
    [canvasEditor],
  );
  const selectedCanvasReferenceKey = JSON.stringify(
    selectedCanvasReferences.map((reference) => [
      reference.id,
      reference.uploadedSrc || reference.src,
      reference.name,
    ]),
  );
  const composerDisabled =
    disabled || (chatComposerMode !== "agent" && (isWorking || isSubmitting)) || !canvasEditor;
  const { data: savedAssetsData } = useAssetList({
    type: "image",
    enabled: !composerDisabled && Boolean(projectId),
  });
  const mentionItems = useMemo((): CategorizedMentionItem[] => {
    if (document.references.length >= referenceLimit) return [];
    const attached = document.references
      .filter((reference) => reference.uploadState === "ready")
      .map((reference) => ({
        id: reference.id,
        src: reference.uploadedUrl || reference.url,
        uploadedSrc: reference.uploadedUrl || reference.url,
        name: reference.label,
        locked: false,
        status: "ready" as const,
      }));
    const mergedCanvasAndAttached = addReferenceImages(
      canvasReferenceImages,
      attached,
      Number.POSITIVE_INFINITY,
    );
    const baseCanvasItems = deriveMentionItemsFromRefs(mergedCanvasAndAttached, t);
    const categorizedCanvasItems: CategorizedMentionItem[] = baseCanvasItems.map((item) => {
      if (item.id.startsWith("canvas-") && canvasEditor) {
        const shapeId = item.id.slice("canvas-".length) as TLShapeId;
        const shape = canvasEditor.getShape(shapeId);
        const meta = shape?.meta as Partial<ImageMeta> | undefined;
        const isGenerated = Boolean(
          shape &&
            (readGenerationBinding(shape.meta) !== null ||
              meta?.source === "ai-generated" ||
              meta?.source === "decomposed-layer"),
        );
        return { ...item, category: isGenerated ? "project" : "reference" };
      }
      return { ...item, category: "reference" };
    });

    const seenUrls = new Set(categorizedCanvasItems.map((item) => item.thumbnailUrl));
    const savedAssetItems: CategorizedMentionItem[] = [];
    for (const asset of savedAssetsData?.items ?? []) {
      if (asset.type !== "image" || !asset.r2Url) continue;
      if (seenUrls.has(asset.r2Url)) continue;
      seenUrls.add(asset.r2Url);
      savedAssetItems.push({
        id: `asset-${asset.id}`,
        name: asset.title,
        type: "image",
        thumbnailUrl: asset.thumbnailR2Url || asset.r2Url,
        sourceUrl: asset.r2Url,
        category: "assets",
      });
    }

    return [...categorizedCanvasItems, ...savedAssetItems];
  }, [
    canvasEditor,
    canvasReferenceImages,
    document.references,
    referenceLimit,
    savedAssetsData?.items,
    t,
  ]);
  // Canvas selection is a preview, never an edit to the user's draft.
  const visiblePendingReferences = getPendingCanvasReferences(
    pendingReferences,
    document.references,
    referenceLimit,
  );
  const {
    send: handleDirectGenerationSend,
    quoteMicroUsd,
    approvedMicroUsd,
    quoteUnavailable,
  } = useChatDirectGenerationSend({
    references: document.references,
    pendingReferences: visiblePendingReferences,
    editor: canvasEditor,
    projectId,
    moodboardId: activeMoodboardId,
  });

  const commitCanvasReferences = useCallback(() => {
    captureCanvasSelectionRef.current = false;
    composerEditorRef.current?.insertReferences(pendingReferences, false);
    setPendingReferences([]);
  }, [pendingReferences]);
  useImperativeHandle(
    directionRef,
    (): AppendInspiration => (text, intent) => {
      if (
        composerDisabled ||
        isSubmitting ||
        isWorking ||
        chatComposerMode !== "agent" ||
        !projectId ||
        useAIStore.getState().projectId !== projectId ||
        useAgentStore.getState().activeProjectId !== projectId
      )
        return false;
      return composerEditorRef.current?.appendDirection?.(text, intent) ?? false;
    },
  );
  const canUseSelectedCanvasImages = selectedCanvasReferences.length > 0;
  const canSend =
    !composerDisabled &&
    !isSubmitting &&
    !unavailableVideoSelection &&
    !!projectId &&
    (hasComposerContent(document.content) ||
      visiblePendingReferences.length > 0 ||
      composerDraft.trim().length > 0);
  const hasModeSelection =
    chatComposerMode === "agent" ? Boolean(selectedShapeInfo) : selectedCanvasReferences.length > 0;
  let placeholderKey = getChatModePlaceholderKey(chatComposerMode, hasModeSelection);
  if (isWorking && chatComposerMode === "agent") {
    placeholderKey =
      appendCoordinator.items.length > 0 && !hasComposerContent(document.content)
        ? "chat.append.placeholderSteerAll"
        : "chat.append.placeholderWorking";
  }

  useEffect(() => {
    if (!pendingComposerSkill || chatComposerMode !== "agent") return;
    composerEditorRef.current?.insertSkill(pendingComposerSkill);
    requestComposerSkill(null);
  }, [chatComposerMode, pendingComposerSkill, requestComposerSkill]);

  const handleDocumentChange = useCallback(
    (nextDocument: SerializedComposerDocument) => {
      draftRevisionRef.current += 1;
      setDocument(nextDocument);
      setComposerDraft(nextDocument.text);
    },
    [setComposerDraft],
  );

  const insertReferences = useCallback(
    (references: RefImage[], focus = true) => {
      const currentCount =
        composerEditorRef.current?.getDocument()?.references.length ?? document.references.length;
      const slots = referenceLimit - currentCount;
      if (slots <= 0) {
        toast.info(t("chat.referenceLimit", { count: referenceLimit }));
        return;
      }
      composerEditorRef.current?.insertReferences(references.slice(0, slots), focus);
      if (references.length > slots) {
        toast.info(t("chat.referenceLimit", { count: referenceLimit }));
      }
    },
    [document.references.length, referenceLimit, t],
  );

  const handleReferenceFiles = useCallback(
    async (files: readonly File[]) => {
      if (!projectId) return;
      let normalizedFiles: (File | null)[];
      try {
        normalizedFiles = await Promise.all(files.map(normalizeImageFile));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("chat.referenceUploadFailed"));
        return;
      }
      if (useAIStore.getState().projectId !== projectId) return;
      const imageFiles = normalizedFiles.filter((file): file is File => !!file);
      if (imageFiles.length !== files.length) toast.error(t("errors.uploadUnsupportedType"));
      if (imageFiles.length === 0) return;

      const currentDocument = composerEditorRef.current?.getDocument();
      if (!currentDocument) return;
      const slots = referenceLimit - currentDocument.references.length;
      if (slots <= 0) {
        toast.info(t("chat.referenceLimit", { count: referenceLimit }));
        return;
      }
      const references = imageFiles.slice(0, slots).map(createUploadingReferenceImage);
      insertReferences(references);

      if (imageFiles.length > slots) {
        toast.info(t("chat.referenceLimit", { count: referenceLimit }));
      }

      for (const reference of references) {
        const file = reference.file;
        if (!file) continue;
        void uploadReferenceImageFile({
          projectId,
          file,
          klingLongImage:
            chatComposerMode === "generate-image" && directImageModel.longImage === true,
        })
          .then((uploaded) => {
            composerEditorRef.current?.updateReference(reference.id, {
              url: uploaded.r2Url,
              uploadedUrl: uploaded.r2Url,
              uploadState: "ready",
            });
            URL.revokeObjectURL(reference.src);
          })
          .catch((error) => {
            composerEditorRef.current?.updateReference(reference.id, {
              uploadState: "failed",
            });
            toast.error(error instanceof Error ? error.message : t("chat.referenceUploadFailed"));
          });
      }
    },
    [chatComposerMode, directImageModel.longImage, insertReferences, projectId, referenceLimit, t],
  );

  const handleReferenceInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = "";
      handleReferenceFiles(files);
    },
    [handleReferenceFiles],
  );

  const canAcceptReferenceDrop =
    !composerDisabled && !!projectId && document.references.length < referenceLimit;

  const handleReferenceDragEnter = useCallback(
    (event: DragEvent<HTMLFieldSetElement>) => {
      if (!isFileDrag(event.dataTransfer.types)) return;
      event.preventDefault();
      referenceDragDepthRef.current += 1;
      if (canAcceptReferenceDrop) setIsReferenceDragActive(true);
    },
    [canAcceptReferenceDrop],
  );

  const handleReferenceDragOver = useCallback(
    (event: DragEvent<HTMLFieldSetElement>) => {
      if (!isFileDrag(event.dataTransfer.types)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = canAcceptReferenceDrop ? "copy" : "none";
    },
    [canAcceptReferenceDrop],
  );

  const handleReferenceDragLeave = useCallback((event: DragEvent<HTMLFieldSetElement>) => {
    if (!isFileDrag(event.dataTransfer.types)) return;
    event.preventDefault();
    referenceDragDepthRef.current = Math.max(0, referenceDragDepthRef.current - 1);
    if (referenceDragDepthRef.current === 0) setIsReferenceDragActive(false);
  }, []);

  const handleReferenceDrop = useCallback(
    (event: DragEvent<HTMLFieldSetElement>) => {
      if (!isFileDrag(event.dataTransfer.types)) return;
      event.preventDefault();
      event.stopPropagation();
      referenceDragDepthRef.current = 0;
      setIsReferenceDragActive(false);
      if (composerDisabled || !projectId) return;
      handleReferenceFiles(Array.from(event.dataTransfer.files));
    },
    [composerDisabled, handleReferenceFiles, projectId],
  );

  const handlePickReferenceFromCanvas = useCallback(() => {
    if (!canvasEditor) return;
    captureCanvasSelectionRef.current = false;
    enterPickRefImageModeForGeneration((shapeId, src) => {
      const reference = getCanvasReferenceImage(canvasEditor, shapeId);
      insertReferences(
        reference
          ? [reference]
          : [{ id: `canvas-${shapeId}`, src, uploadedSrc: src, locked: false, status: "ready" }],
      );
    }, "composer");
  }, [canvasEditor, enterPickRefImageModeForGeneration, insertReferences]);

  const handleUseSelectedCanvasReferences = useCallback(() => {
    if (selectedCanvasReferences.length === 0) {
      toast.info(t("chat.noCanvasReferenceSelection"));
      return;
    }
    captureCanvasSelectionRef.current = false;
    insertReferences(selectedCanvasReferences);
  }, [insertReferences, selectedCanvasReferences, t]);

  useEffect(() => {
    if (chatComposerMode !== "agent" && document.skill)
      composerEditorRef.current?.insertSkill(null);
  }, [chatComposerMode, document.skill]);

  const handleSend = useCallback(
    async (intent: ComposerSubmitIntent = "queue") => {
      if (submittingRef.current) return;
      if (isSessionPending || !session?.user.id) return;
      if (composerDisabled || !projectId || !canvasEditor) return;
      commitCanvasReferences();
      let snapshot = composerEditorRef.current?.confirmPending();
      if (!snapshot || !hasComposerContent(snapshot.content)) {
        if (isWorking && intent === "steer") await appendCoordinator.steerAll();
        return;
      }
      if (snapshot.references.some((reference) => reference.uploadState === "uploading")) {
        toast.info(t("chat.referencesUploading"));
        return;
      }
      if (snapshot.references.some((reference) => reference.uploadState === "failed")) {
        toast.error(t("chat.referencesFailed"));
        return;
      }
      if (chatComposerMode === "agent") {
        const state = useAgentStore.getState();
        if (!state.chatAutoModel && !hasAvailableVideoModelSelection(state.chatVideoModels)) {
          toast.error(t("chat.unavailableVideoModelSelection"));
          return;
        }
      }

      const text = snapshot.content
        .flatMap((part) => (part.type === "text" ? [part.content] : []))
        .join("");
      const photos = [
        ...snapshot.references.map((ref) => ref.uploadedUrl || ref.url),
        ...snapshot.pins.map((pin) => pin.imageUrl),
      ];
      if (!snapshot.skill && chatComposerMode !== "agent") {
        if (snapshot.pins.length) {
          toast.info(t("chat.pins.agentModeRequired"));
          return;
        }
        if (!extractGenerationPrompt(snapshot.content)) return;
        if (chatComposerMode === "generate-image" && snapshot.references.length > referenceLimit) {
          toast.error(t("chat.referenceLimit", { count: referenceLimit }));
          return;
        }
        if (
          chatComposerMode === "generate-video" &&
          directVideoInputMode === "start-end" &&
          snapshot.references.length < 2
        ) {
          toast.info(t("actionBar.startEndFramesRequired"));
          return;
        }
        if (quoteUnavailable) {
          toast.info(t("actionBar.referenceQuoteUnavailable"));
          return;
        }
      }

      const generationOverrides = useAgentStore.getState().getChatGenerationOverrides();
      const capturedRevision = draftRevisionRef.current;
      const captureSequence = ++captureSequenceRef.current;
      submittingRef.current = true;
      setIsSubmitting(true);
      const releaseCapture = () => {
        if (captureSequence !== captureSequenceRef.current) return;
        submittingRef.current = false;
        setIsSubmitting(false);
      };
      const clearCapturedDraft = (keepHomeReceipt = false) => {
        let cleared = false;
        if (
          canClearCapturedDraft(
            capturedRevision,
            draftRevisionRef.current,
            projectId,
            useAIStore.getState().projectId,
          )
        ) {
          composerEditorRef.current?.clear();
          captureCanvasSelectionRef.current = true;
          if (!keepHomeReceipt) discardPendingGenerationDraft(projectId);
          cleared = true;
        }
        return cleared;
      };
      let directClearedRevision: number | null = null;
      let sent = false;
      try {
        const pending = readPendingGenerationDraft(projectId);
        const homeSubmission =
          pending &&
          pending.skill?.skillId === snapshot.skill?.skillId &&
          pending.prompt.trim() === text.trim() &&
          JSON.stringify(pending.referenceImages ?? []) === JSON.stringify(photos) &&
          !snapshot.pins.length
            ? pending.homeSubmission
            : undefined;
        if (
          pending?.homeSubmission?.quoteToken &&
          pending.skill?.skillId === snapshot.skill?.skillId &&
          !homeSubmission
        )
          throw new Error(t("projects:home.catalog.requoteHome"));
        const directGeneration = !snapshot.skill && chatComposerMode !== "agent";
        if (directGeneration && (await promptFirstPurchase(session.user.id))) return;
        if (useAIStore.getState().projectId !== projectId) return;
        if (!directGeneration) {
          const store = useGenerationTaskStore.getState();
          const ids = selectPollableGenerationTaskIds(store);
          if (store.currentProjectId === projectId && ids.length)
            void store.refreshTasks(ids.slice(0, 100)).catch(console.error);
        }
        snapshot = await resolveSketchComposerReferences(canvasEditor, projectId, snapshot);
        if (useAIStore.getState().projectId !== projectId) return;
        if (!directGeneration) {
          let captured = false;
          await appendCoordinator.submitDraft({
            snapshot: {
              document: snapshot,
              moodboardId: activeMoodboardId,
              generationOverrides,
              homeSubmission,
            },
            intent,
            onCaptured: () => {
              captured = true;
              if (!isWorking) useAgentStore.getState().requestChatScrollToBottom();
              clearCapturedDraft(Boolean(homeSubmission?.quoteToken));
              releaseCapture();
            },
          });
          if (!captured && useAIStore.getState().projectId === projectId) {
            toast.info(
              t(
                appendCoordinator.items.length >= 3
                  ? "chat.append.full"
                  : "chat.append.unavailable",
              ),
            );
          }
          return;
        }
        if (clearCapturedDraft()) {
          directClearedRevision = draftRevisionRef.current;
          canvasEditor.focus();
        }
        sent = await handleDirectGenerationSend(snapshot);
        if (
          !sent &&
          directClearedRevision !== null &&
          canClearCapturedDraft(
            directClearedRevision,
            draftRevisionRef.current,
            projectId,
            useAIStore.getState().projectId,
          )
        )
          composerEditorRef.current?.restore(snapshot);
        if (sent) {
          queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
          queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) });
        }
      } catch (error) {
        if (
          !sent &&
          directClearedRevision !== null &&
          canClearCapturedDraft(
            directClearedRevision,
            draftRevisionRef.current,
            projectId,
            useAIStore.getState().projectId,
          )
        )
          composerEditorRef.current?.restore(snapshot);
        toast.error(error instanceof Error ? error.message : t("common:errors.operationFailed"));
      } finally {
        releaseCapture();
      }
    },
    [
      activeMoodboardId,
      appendCoordinator,
      canvasEditor,
      chatComposerMode,
      composerDisabled,
      commitCanvasReferences,
      directVideoInputMode,
      handleDirectGenerationSend,
      quoteUnavailable,
      isSessionPending,
      isWorking,
      projectId,
      queryClient,
      referenceLimit,
      session?.user.id,
      t,
    ],
  );
  pinSubmitRef.current = () => {
    void handleSend();
  };

  useEffect(() => {
    if (!captureCanvasSelectionRef.current) return;
    if (lastPendingSelectionKeyRef.current === selectedCanvasReferenceKey) return;
    lastPendingSelectionKeyRef.current = selectedCanvasReferenceKey;
    setPendingReferences(selectedCanvasReferences);
  }, [selectedCanvasReferenceKey, selectedCanvasReferences]);

  useEffect(() => {
    if (disabled || restoredStorageRef.current || !composerEditorRef.current?.getDocument()) return;
    restoredStorageRef.current = true;
    try {
      const savedDraft = draftStorageKey && window.localStorage.getItem(draftStorageKey);
      if (!savedDraft) return;
      try {
        const json = JSON.parse(savedDraft);
        if (json?.type === "doc") {
          composerEditorRef.current.restore(serializeComposerDocument(json));
          return;
        }
      } catch {
        /* Existing drafts were stored as plain text. */
      }
      composerEditorRef.current.restore(
        serializeComposerDocument({
          type: "doc",
          content: savedDraft
            .split("\n")
            .map((line) =>
              line
                ? { type: "paragraph", content: [{ type: "text", text: line }] }
                : { type: "paragraph" },
            ),
        }),
      );
    } catch {
      /* Storage can be disabled; editing must remain available. */
    }
  }, [disabled, draftStorageKey]);

  useEffect(() => {
    if (disabled || !canvasEditor || !restoredStorageRef.current || !pendingReferenceIds.length)
      return;
    const state = useAgentStore.getState();
    if (state.editorRef !== canvasEditor || state.pendingComposerReferences !== pendingReferenceIds)
      return;
    const references = state
      .takeComposerReferences()
      .map((id) => getCanvasReferenceImage(canvasEditor, id))
      .filter((ref) => ref != null);
    if (references.length) insertReferences(references, false);
  }, [canvasEditor, disabled, insertReferences, pendingReferenceIds]);

  useEffect(() => {
    if (!restoredStorageRef.current || !draftStorageKey || submittingRef.current) return;
    // Read the editor, since another hydration effect may have just restored it.
    const snapshot = composerEditorRef.current?.getDocument() ?? document;
    try {
      if (hasComposerContent(snapshot.content))
        window.localStorage.setItem(draftStorageKey, JSON.stringify(snapshot.editorJson));
      else window.localStorage.removeItem(draftStorageKey);
    } catch {
      /* Best-effort editing backup. */
    }
  }, [document, draftStorageKey]);

  useHomeGenerationDraft({
    projectId,
    disabled: disabled || !canvasEditor || isSessionPending || !session?.user.id,
    composer: composerEditorRef,
    onSend: handleSend,
    onInitialDraftHandled,
  });

  return (
    <div className="px-3 pb-3 pt-2">
      <input
        ref={referenceInputRef}
        type="file"
        accept={
          chatComposerMode === "generate-image" && directImageModel.longImage
            ? "image/jpeg,image/png,.jpg,.jpeg,.png"
            : "image/*"
        }
        multiple
        className="sr-only"
        onChange={handleReferenceInputChange}
      />
      <AgentAppendQueueDock coordinator={appendCoordinator} isWorking={isWorking} />
      <fieldset
        ref={composerShellRef}
        data-agent-composer-shell
        onDragEnter={handleReferenceDragEnter}
        onDragOver={handleReferenceDragOver}
        onDragLeave={handleReferenceDragLeave}
        onDrop={handleReferenceDrop}
        className={cn(
          "relative min-w-0 overflow-hidden rounded-[24px] border border-border bg-background/74 shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04),0_18px_42px_hsl(var(--background)/0.46)] transition-colors focus-within:border-ring/80 focus-within:ring-1 focus-within:ring-ring/25",
          chatComposerMode === "agent" && "chat-composer-agent-surface",
        )}
      >
        <div className="relative min-h-[138px] px-4 pb-2 pt-4">
          {visiblePendingReferences.length > 0 && (
            <div data-canvas-reference-preview className="mb-2 flex flex-wrap gap-1.5">
              {visiblePendingReferences.map((reference, index) => (
                <ComposerReferenceChip
                  key={reference.id}
                  attrs={{
                    id: reference.id,
                    url: reference.src,
                    uploadedUrl: reference.uploadedSrc ?? "",
                    label:
                      reference.name ||
                      t("chat.referenceMentionLabel", {
                        index: document.references.length + index + 1,
                      }),
                    pending: true,
                    uploadState: "ready",
                  }}
                  onRemove={() =>
                    setPendingReferences((refs) => refs.filter((ref) => ref.id !== reference.id))
                  }
                />
              ))}
            </div>
          )}
          <ChatComposerEditor
            ref={composerEditorRef}
            value={composerDraft}
            disabled={composerDisabled}
            mentionItems={mentionItems}
            getReferenceLabel={(index) => t("chat.referenceMentionLabel", { index })}
            placeholder={t(placeholderKey)}
            onChange={handleDocumentChange}
            onBlur={() => {
              captureCanvasSelectionRef.current = true;
              lastPendingSelectionKeyRef.current = null;
            }}
            onFocus={commitCanvasReferences}
            onSlashTrigger={() => {
              if (chatComposerMode === "agent") {
                skillOpener.current = null;
                skillAnchorRef.current = composerShellRef.current;
                setSkillPickerOpen(true);
              }
            }}
            onSubmit={(intent) => void handleSend(intent)}
          />
        </div>
        {unavailableVideoSelection && (
          <p role="alert" className="px-4 pb-2 text-xs text-destructive">
            {t("chat.unavailableVideoModelSelection")}
          </p>
        )}
        {document.skill &&
          document.references.length === 0 &&
          (isAgentEffectSkillId(document.skill.skillId) ||
            !document.content.some((part) => part.type === "text" && part.content.trim())) && (
            <p className="px-4 pb-2 text-xs text-muted-foreground" role="status">
              {isAgentEffectSkillId(document.skill.skillId)
                ? t(
                    styleSkillInputs(document.skill.skillId).some(
                      (role) => role.kind === "image" && role.min > 0,
                    )
                      ? "chat.skills.requiredPhoto"
                      : "chat.skills.optionalReference",
                  )
                : t(`agent.skills.${document.skill.skillId}Description`)}
            </p>
          )}
        {accessory ? (
          <div className="flex min-w-0 items-center gap-1 px-3 pb-1">{accessory}</div>
        ) : null}
        <ComposerControlRow
          currentPrompt={document.text}
          hasReferenceImages={document.references.length > 0 || visiblePendingReferences.length > 0}
          referenceCount={document.references.length + visiblePendingReferences.length}
          referenceDisabled={
            composerDisabled || !projectId || document.references.length >= referenceLimit
          }
          skillsDisabled={composerDisabled}
          canUseSelectedCanvasImages={canUseSelectedCanvasImages}
          onInsertMentionTrigger={() => composerEditorRef.current?.insertMentionTrigger()}
          onInsertPrompt={(prompt) => composerEditorRef.current?.insertText(prompt)}
          onOpenSkills={(trigger) => {
            skillOpener.current = trigger;
            skillAnchorRef.current = trigger ?? composerShellRef.current;
            setSkillPickerOpen(true);
          }}
          onUploadReference={() => referenceInputRef.current?.click()}
          onPickReferenceFromCanvas={handlePickReferenceFromCanvas}
          onUseSelectedCanvasReferences={handleUseSelectedCanvasReferences}
          skillPickerSlot={
            <SkillPicker
              hideTrigger
              anchorRef={skillAnchorRef}
              open={skillPickerOpen}
              onOpenChange={setSkillPickerOpen}
              onEscape={() => {
                if (skillOpener.current?.isConnected) skillOpener.current.focus();
                else composerEditorRef.current?.focus();
              }}
              disabled={composerDisabled}
              committedSkillId={document.skill?.skillId ?? null}
              onSelect={(skill) => {
                useAgentStore.getState().setChatComposerMode("agent", projectId);
                composerEditorRef.current?.insertSkill(skill, true);
              }}
            />
          }
          isWorking={isWorking}
          isSubmitting={isSubmitting}
          quoteMicroUsd={quoteMicroUsd}
          approvedMicroUsd={approvedMicroUsd}
          canSend={canSend && !quoteUnavailable}
          onSend={() => void handleSend()}
          onInterrupt={appendCoordinator.stop}
        />
        {isReferenceDragActive ? (
          <div
            data-agent-reference-drop-overlay
            className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-[24px] border border-dashed border-ring bg-background/95 text-xs font-medium text-foreground shadow-xs backdrop-blur-xs"
          >
            <UploadSimpleIcon className="h-5 w-5 text-muted-foreground" />
            <span>{t("chat.dropReferenceImages")}</span>
          </div>
        ) : null}
      </fieldset>
    </div>
  );
}
