import { agentEventKeys } from "@/hooks/use-agent-events";
import { deriveMentionItemsFromRefs } from "@/hooks/use-mention-items";
import { sendAgentMessage } from "@/lib/agent/agent-client";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useMoodboardStore } from "@/stores/use-moodboard-store";
import { useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useValue } from "tldraw";
import { ComposerControlRow } from "./chat-composer-controls";
import { type SerializedComposerDocument, hasComposerContent } from "./chat-composer-document";
import { ChatComposerEditor, type ChatComposerEditorHandle } from "./chat-composer-editor";
import {
  MAX_AGENT_REFERENCE_IMAGES,
  addReferenceImages,
  getCanvasReferenceImage,
  getCanvasReferenceImages,
  getSelectedCanvasReferenceImages,
} from "./chat-composer-references";
import type { RefImage } from "./reference-image-row";
import { createUploadingReferenceImage, uploadReferenceImageFile } from "./reference-image-upload";

const EMPTY_DOCUMENT: SerializedComposerDocument = {
  content: [],
  text: "",
  references: [],
};

function getChatDraftStorageKey(projectId: string | null) {
  return projectId ? `berryon-chat-draft:${projectId}` : null;
}

export function ChatPanelComposer({ disabled = false }: { disabled?: boolean }) {
  const canvasEditor = useAgentStore((state) => state.editorRef);
  const composerDraft = useAgentStore((state) => state.composerDraft);
  const isWorking = useAgentStore((state) => state.isWorking);
  const interrupt = useAgentStore((state) => state.interrupt);
  const selectedShapeInfo = useAgentStore((state) => state.selectedShapeInfo);
  const setComposerDraft = useAgentStore((state) => state.setComposerDraft);
  const projectId = useAIStore((state) => state.projectId);
  const enterPickRefImageModeForGeneration = useAIStore(
    (state) => state.enterPickRefImageModeForGeneration,
  );
  const activeMoodboardId = useMoodboardStore((state) =>
    projectId ? (state.activeByProject[projectId] ?? null) : null,
  );
  const [document, setDocument] = useState(EMPTY_DOCUMENT);
  const composerEditorRef = useRef<ChatComposerEditorHandle>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const captureCanvasSelectionRef = useRef(false);
  const lastPendingSelectionKeyRef = useRef<string | null>(null);
  const queryClient = useQueryClient();
  const { t } = useTranslation("canvas");
  const draftStorageKey = useMemo(() => getChatDraftStorageKey(projectId), [projectId]);

  const selectedCanvasReferences = useMemo(() => {
    if (!canvasEditor || !selectedShapeInfo) return [];
    return getSelectedCanvasReferenceImages(canvasEditor);
  }, [canvasEditor, selectedShapeInfo]);
  const canvasReferenceImages = useValue(
    "agent composer mention candidates",
    () => (canvasEditor ? getCanvasReferenceImages(canvasEditor) : []),
    [canvasEditor],
  );
  const selectedCanvasReferenceKey = selectedCanvasReferences
    .map((reference) => `${reference.id}:${reference.uploadedSrc || reference.src}`)
    .join("|");
  const mentionItems = useMemo(() => {
    if (document.references.length >= MAX_AGENT_REFERENCE_IMAGES) return [];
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
    return deriveMentionItemsFromRefs(
      addReferenceImages(canvasReferenceImages, attached, Number.POSITIVE_INFINITY),
      t,
    );
  }, [canvasReferenceImages, document.references, t]);
  const canUseSelectedCanvasImages = selectedCanvasReferences.length > 0;
  const composerDisabled = disabled || isWorking || !canvasEditor;
  const canSend =
    !composerDisabled &&
    !!projectId &&
    (hasComposerContent(document.content) || composerDraft.trim().length > 0);

  const handleDocumentChange = useCallback(
    (nextDocument: SerializedComposerDocument) => {
      setDocument(nextDocument);
      setComposerDraft(nextDocument.text);
    },
    [setComposerDraft],
  );

  const insertReferences = useCallback(
    (references: RefImage[]) => {
      const slots = MAX_AGENT_REFERENCE_IMAGES - document.references.length;
      if (slots <= 0) {
        toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
        return;
      }
      composerEditorRef.current?.insertReferences(references.slice(0, slots));
      if (references.length > slots) {
        toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
      }
    },
    [document.references.length, t],
  );

  const handleReferenceFiles = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.currentTarget.files ?? []).filter((file) =>
        file.type.startsWith("image/"),
      );
      event.currentTarget.value = "";
      if (!projectId || files.length === 0) return;

      const slots = MAX_AGENT_REFERENCE_IMAGES - document.references.length;
      if (slots <= 0) {
        toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
        return;
      }
      const references = files.slice(0, slots).map(createUploadingReferenceImage);
      insertReferences(references);

      for (const reference of references) {
        if (!reference.file) continue;
        void uploadReferenceImageFile({ projectId, file: reference.file })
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
    [document.references.length, insertReferences, projectId, t],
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
    });
  }, [canvasEditor, enterPickRefImageModeForGeneration, insertReferences]);

  const handleUseSelectedCanvasReferences = useCallback(() => {
    if (selectedCanvasReferences.length === 0) {
      toast.info(t("chat.noCanvasReferenceSelection"));
      return;
    }
    captureCanvasSelectionRef.current = false;
    insertReferences(selectedCanvasReferences);
  }, [insertReferences, selectedCanvasReferences, t]);

  const handleSend = useCallback(async () => {
    if (composerDisabled || !projectId || !canvasEditor) return;
    const snapshot = composerEditorRef.current?.confirmPending();
    if (!snapshot || !hasComposerContent(snapshot.content)) return;
    if (snapshot.references.some((reference) => reference.uploadState === "uploading")) {
      toast.info(t("chat.referencesUploading"));
      return;
    }
    if (snapshot.references.some((reference) => reference.uploadState === "failed")) {
      toast.error(t("chat.referencesFailed"));
      return;
    }

    composerEditorRef.current?.clear();
    setDocument(EMPTY_DOCUMENT);
    setComposerDraft("");
    if (draftStorageKey) window.localStorage.removeItem(draftStorageKey);

    const sent = await sendAgentMessage({
      editor: canvasEditor,
      projectId,
      content: snapshot.content,
      moodboardId: activeMoodboardId,
    });
    if (!sent) return;

    queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
    queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) });
  }, [
    activeMoodboardId,
    canvasEditor,
    composerDisabled,
    draftStorageKey,
    projectId,
    queryClient,
    setComposerDraft,
    t,
  ]);

  useEffect(() => {
    if (!captureCanvasSelectionRef.current) return;
    if (lastPendingSelectionKeyRef.current === selectedCanvasReferenceKey) return;
    lastPendingSelectionKeyRef.current = selectedCanvasReferenceKey;
    composerEditorRef.current?.replacePendingReferences(selectedCanvasReferences);
  }, [selectedCanvasReferenceKey, selectedCanvasReferences]);

  useEffect(() => {
    if (!canvasEditor || disabled) return;
    const frame = window.requestAnimationFrame(() => composerEditorRef.current?.focus("end"));
    return () => window.cancelAnimationFrame(frame);
  }, [canvasEditor, disabled]);

  useEffect(() => {
    if (!draftStorageKey) return;
    const savedDraft = window.localStorage.getItem(draftStorageKey);
    if (savedDraft) setComposerDraft(savedDraft);
  }, [draftStorageKey, setComposerDraft]);

  useEffect(() => {
    if (!draftStorageKey) return;
    if (composerDraft.trim()) {
      window.localStorage.setItem(draftStorageKey, composerDraft);
    } else {
      window.localStorage.removeItem(draftStorageKey);
    }
  }, [composerDraft, draftStorageKey]);

  return (
    <div className="px-3 pb-3 pt-2">
      <input
        ref={referenceInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={handleReferenceFiles}
      />
      <div
        data-agent-composer-shell
        className="overflow-hidden rounded-[24px] border border-border bg-background/[0.74] shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04),0_18px_42px_hsl(var(--background)/0.46)] transition-colors focus-within:border-ring/80 focus-within:ring-1 focus-within:ring-ring/25"
      >
        <div className="relative min-h-[138px] px-4 pb-2 pt-4">
          <ChatComposerEditor
            ref={composerEditorRef}
            value={composerDraft}
            disabled={composerDisabled}
            mentionItems={mentionItems}
            getReferenceLabel={(index) => t("chat.referenceMentionLabel", { index })}
            placeholder={`${selectedShapeInfo ? t("chat.placeholderWithSelection") : t("chat.placeholderDefault")} ${t("chat.composerHintNewline")}`}
            onChange={handleDocumentChange}
            onBlur={() => {
              captureCanvasSelectionRef.current = true;
              lastPendingSelectionKeyRef.current = null;
            }}
            onFocus={() => {
              captureCanvasSelectionRef.current = false;
            }}
            onSubmit={() => void handleSend()}
          />
        </div>
        <ComposerControlRow
          currentPrompt={document.text}
          referenceDisabled={
            composerDisabled ||
            !projectId ||
            document.references.length >= MAX_AGENT_REFERENCE_IMAGES
          }
          canUseSelectedCanvasImages={canUseSelectedCanvasImages}
          onInsertMentionTrigger={() => composerEditorRef.current?.insertMentionTrigger()}
          onInsertPrompt={(prompt) => composerEditorRef.current?.insertText(prompt)}
          onUploadReference={() => referenceInputRef.current?.click()}
          onPickReferenceFromCanvas={handlePickReferenceFromCanvas}
          onUseSelectedCanvasReferences={handleUseSelectedCanvasReferences}
          isWorking={isWorking}
          canSend={canSend}
          onSend={() => void handleSend()}
          onInterrupt={interrupt}
        />
      </div>
    </div>
  );
}
