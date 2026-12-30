import { TextTIcon } from "@phosphor-icons/react";
import {
  getVideoModelConfig,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import {
  ComposerPromptWell,
  ComposerSheen,
  floatingComposerClass,
} from "@/components/canvas/floating-surface";
import { StartEndFrameRow } from "@/components/canvas/start-end-frame-row";
import {
  ComposerModeTabs,
  VIDEO_INPUT_MODE_ICONS,
} from "@/components/canvas/video-input-mode-select";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { getApiKeyNeed } from "@/lib/api-keys";
import { useBillingEnabled, useCostLabel } from "@/lib/billing-display";
import {
  FLOW_IMAGE_MODEL,
  getNodeFlowInputs,
  getNodeFlowRun,
  isNodeFlowConnectionTypeAllowed,
  isNodeFlowNodeLocked,
  isNodeFlowRunActive,
} from "@/lib/node-flow";
import { getNodeFlowImageDraftSettings } from "@/lib/node-flow-image-settings";
import { previewNodeFlowRequest } from "@/lib/node-flow-quote";
import {
  getFrozenNodeFlowReferences,
  getNodeFlowAssetReferences,
  getNodeFlowReferences,
  type NodeFlowReference,
  previewNodeFlowPrompt,
} from "@/lib/node-flow-references";
import {
  getNodeFlowErrorKey,
  getNodeFlowRunLifecycle,
  type NodeFlowRunLifecycleKind,
} from "@/lib/node-flow-run-lifecycle";
import { getNodeFlowVideoFramePlan } from "@/lib/node-flow-video-frames";
import { clampNodeFlowVideoSettings, getNodeFlowVideoModes } from "@/lib/node-flow-video-settings";
import { cn } from "@/lib/utils";
import {
  changeNodeFlowBatchResultMode,
  useNodeFlowBatchResultMode,
} from "@/pages/node-flow/use-node-flow-batch-result-mode";
import { ComposerFooter, ComposerSubmit } from "./composer-footer";
import { NodeFlowImageSettings } from "./composer-settings";
import { useNodeFlowUI } from "./context";
import { useNodeFlowImageEdit } from "./image-edit-context";
import { NodeFlowImageModelSelector } from "./image-model-selector";
import { getNodeFlowVideoPresentation } from "./node-flow-video-presentation";
import { NodeFlowPromptEditor } from "./prompt-editor";
import { NodeFlowReferenceStrip, toReferenceImage } from "./reference-strip";
import { NodeFlowVideoControls } from "./video-controls";

export function NodeFlowComposer({
  node,
  visible = true,
}: {
  node: NodeFlowNode;
  visible?: boolean;
}) {
  // Only image and video nodes generate here; text and audio have their own editors.
  if (node.type !== "image" && node.type !== "video") return null;
  return <MediaComposer node={node} visible={visible} />;
}

// The run button keeps the primary generation label until a finished run can be retried. A
// succeeded run stays "Generate" because asking for another batch is a fresh request, not a retry.
const RETRY_RUN_KINDS: ReadonlySet<NodeFlowRunLifecycleKind> = new Set([
  "failed",
  "cancelled",
  "partial",
]);

function generationPreview(document: NodeFlowDocument, node: NodeFlowNode, active: boolean) {
  try {
    return { value: previewNodeFlowRequest(document, node, active), error: null };
  } catch (error) {
    return {
      value: null,
      error: error instanceof Error ? error.message : "runFailed",
    };
  }
}

/**
 * VI04: the frame planner is a pure projection of the persisted settings and the ordered
 * references. A stale combination (for example two start-end frames plus a third reference) is
 * already reported by the generation preview; keep the composer renderable without a plan.
 */
function videoFramePlanPreview(
  settings: NodeFlowVideoDraft,
  references: readonly NodeFlowReference[],
) {
  try {
    return getNodeFlowVideoFramePlan(settings, references);
  } catch {
    return null;
  }
}

function MediaComposer({ node, visible }: { node: NodeFlowNode; visible: boolean }) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel();
  const billingEnabled = useBillingEnabled();
  const batchResultMode = useNodeFlowBatchResultMode();
  const ui = useNodeFlowUI();
  const imageEdit = useNodeFlowImageEdit();
  const lifecycle = getNodeFlowRunLifecycle(ui.document, node.id);
  const keyNeed = getApiKeyNeed(lifecycle.errorCode);
  const run = getNodeFlowRun(ui.document, node.id);
  const active = isNodeFlowRunActive(run);
  const inputs = active && run ? run.inputs : getNodeFlowInputs(ui.document, node.id);
  const references: NodeFlowReference[] =
    active && run
      ? getFrozenNodeFlowReferences(ui.document, run)
      : getNodeFlowReferences(ui.document, node.id);
  const locked = ui.disabled || isNodeFlowNodeLocked(ui.document, node.id);
  const runError = lifecycle.errorCode
    ? t(getNodeFlowErrorKey(lifecycle.errorCode))
    : lifecycle.error;
  const composerError = node.media || keyNeed ? runError : null;
  const recovering = lifecycle.kind === "unknown";
  const cancelling = lifecycle.kind === "cancelling";
  const isImage = node.type === "image";
  const frozenImage = active && run?.request.kind === "image" ? run.request.input : null;
  const frozenVideo = active && run?.request.kind === "video" ? run.request.input : null;
  const draftSource: NodeFlowNode["draft"] = frozenImage
    ? {
        prompt: frozenImage.prompt,
        promptParts: run?.promptParts,
        count: frozenImage.numberOfImages as NodeFlowNode["draft"]["count"],
        image: {
          model: frozenImage.model,
          aspectRatio: frozenImage.aspectRatio,
          imageSize: frozenImage.imageSize,
          quality: frozenImage.quality,
          width: frozenImage.width,
          height: frozenImage.height,
          midjourneyOptions: frozenImage.midjourneyOptions,
          negativePrompt: frozenImage.negativePrompt,
        },
      }
    : frozenVideo
      ? {
          ...node.draft,
          prompt: frozenVideo.prompt,
          promptParts: run?.promptParts,
        }
      : node.draft;
  const assetReferences = getNodeFlowAssetReferences(draftSource, references);
  const assetReferenceUrls = assetReferences.map((item) => item.media.url);
  // Frame order can intentionally repeat a URL. Asset mentions are already deduplicated.
  const videoImageCount =
    inputs.filter((input) => !input.mediaType || input.mediaType === "image").length +
    assetReferenceUrls.length;
  const video = getNodeFlowVideoPresentation(node, run, videoImageCount, {
    hasAssets: assetReferenceUrls.length > 0,
    hasClips: inputs.some((input) => input.mediaType === "video" || input.mediaType === "audio"),
  });
  const videoModel = getVideoModelConfig(video.model);
  const videoSupportsAudio = videoModel.supportsAudio === true;
  const videoAudio = video.audio ?? true;
  const videoSettings = {
    model: video.model,
    mode: video.mode,
    duration: video.duration,
    aspectRatio: video.aspectRatio,
    ...(video.resolution && { resolution: video.resolution }),
    ...(videoSupportsAudio && { audio: videoAudio }),
  };
  const framePlan = isImage ? null : videoFramePlanPreview(videoSettings, references);
  const displayedDraft: NodeFlowNode["draft"] = frozenImage
    ? draftSource
    : { ...draftSource, prompt: isImage ? draftSource.prompt : video.prompt };
  const projectedPrompt =
    active && run
      ? {
          prompt: run.request.kind === "image-edit" ? "" : run.request.input.prompt,
          referenceImages: frozenImage?.referenceImages ?? [],
          error: null,
        }
      : previewNodeFlowPrompt(displayedDraft, references);
  const preview = generationPreview(ui.document, node, active);
  const imageModel = displayedDraft.image?.model ?? FLOW_IMAGE_MODEL;
  const imageParametersSettings = isImage
    ? (displayedDraft.image ?? getNodeFlowImageDraftSettings(node))
    : null;
  const hasMissingInput = references.some(
    (reference) => reference.type !== "text" && reference.media === null,
  );
  const hasUnsupportedInput = references.some(
    (reference) =>
      reference.type !== null && !isNodeFlowConnectionTypeAllowed(reference.type, node.type),
  );
  const invalidInput =
    !!projectedPrompt.error || hasUnsupportedInput || hasMissingInput || !!preview.error;
  const microUsd = preview.value?.microUsd ?? null;
  const cancellable = lifecycle.canCancel;
  const nodeSubmitting = ui.isNodeSubmitting ? ui.isNodeSubmitting(node.id) : ui.busy;
  const runDisabled =
    ui.disabled ||
    (!recovering && (nodeSubmitting || active || invalidInput || !projectedPrompt.prompt.trim()));
  let runLabel = t("composer.run");
  if (RETRY_RUN_KINDS.has(lifecycle.kind)) runLabel = t("retry");
  if (recovering) runLabel = t("recoverSubmission");
  let hint: string | null = null;
  if (hasUnsupportedInput) hint = t("unsupportedInputType");
  else if (hasMissingInput) hint = t("composer.waitingForInput");
  else if (projectedPrompt.error) hint = t(projectedPrompt.error);
  else if (preview.error && preview.error !== "missingPrompt") hint = t(preview.error);
  else if (nodeSubmitting && !active) hint = t("runBusy");
  const unavailableQuote =
    isImage && preview.error !== "modelRetired"
      ? t("invalidImageParameters")
      : (hint ?? t("invalidVideoParameters"));
  const estimate = !billingEnabled
    ? null
    : microUsd === null
      ? unavailableQuote
      : t("composer.estimate", { cost: costLabel(microUsd) });
  const submitLabel = estimate ? `${runLabel} · ${estimate}` : runLabel;
  if (
    (run?.request.kind === "image-edit" || run?.request.kind === "video-edit") &&
    lifecycle.kind !== "succeeded"
  ) {
    const cost = costLabel(run.request.approvedMicroUsd);
    return (
      <div
        className={cn(floatingComposerClass, "flex flex-wrap items-center gap-3 px-3.5 py-2")}
        data-node-composer
        data-node-id={node.id}
        data-run-status={lifecycle.kind}
      >
        <ComposerSheen />
        <span className="relative text-xs font-medium">
          {run.request.kind === "video-edit"
            ? t(`videoTools.${run.request.input.tool}`)
            : t(`aiEdit.${run.request.operation}`)}
        </span>
        {lifecycle.labelKey && (
          <Shimmer active={active} className="relative text-xs text-muted-foreground">
            {t(lifecycle.labelKey)}
          </Shimmer>
        )}
        <span className="flex-1" />
        {cost && (
          <span className="relative text-xs text-muted-foreground tabular-nums">{cost}</span>
        )}
        {cancellable && (
          <ComposerSubmit
            kind="stop"
            label={t("cancelRun")}
            disabled={ui.disabled}
            onClick={() => ui.onCancel(node.id)}
          />
        )}
        {lifecycle.canRetry && (
          <Button
            className="h-8 rounded-full px-3 text-xs"
            disabled={ui.disabled || nodeSubmitting}
            onClick={() => ui.onRetryImageEdit?.(node.id, run.id)}
          >
            {t(recovering ? "recoverSubmission" : "retry")}
          </Button>
        )}
        {runError && (
          <p role="alert" className="w-full break-words pb-1 text-xs text-destructive">
            {runError}
          </p>
        )}
        {keyNeed ? (
          <div className="mb-1 flex flex-wrap gap-2 empty:hidden">
            <AddApiKeyButton need={keyNeed} className="h-7" />
          </div>
        ) : null}
      </div>
    );
  }
  const mode = videoSettings.mode;
  const modes = isImage ? [] : getNodeFlowVideoModes(videoSettings.model);
  const updateVideo = (settings: NodeFlowVideoDraft) =>
    ui.onUpdateNode(node.id, { draft: { ...node.draft, video: settings } });
  const pick = () => ui.onPickReference(node.id);
  const upload =
    imageEdit && ui.projectId
      ? () => imageEdit.uploadReferences(ui.projectId!, node.id)
      : undefined;
  const images = references.filter((reference) => reference.type === "image");
  const submit = () => {
    if (!runDisabled) ui.onRun(node.id, billingEnabled ? (microUsd ?? undefined) : undefined);
  };
  const notes = [
    hint,
    recovering && t("unknownRecoverHint"),
    cancelling && t("cancelRequested"),
    lifecycle.partial &&
      t("partialResultHint", {
        count: lifecycle.resultCount,
        requested: lifecycle.requestedCount,
      }),
    ui.pollingError && active && t("pollFailed"),
  ].filter((note): note is string => Boolean(note));

  return (
    <div
      className={floatingComposerClass}
      data-node-composer
      data-node-id={node.id}
      data-run-status={lifecycle.kind}
      data-run-error-code={lifecycle.errorCode ?? undefined}
      data-video-mode={isImage ? undefined : mode}
      data-video-audio={!isImage && videoSupportsAudio ? String(videoAudio) : undefined}
    >
      <ComposerSheen />
      {visible && modes.length > 1 && (
        <div className="relative flex items-center px-3.5 pt-2 pb-1">
          <ComposerModeTabs
            label={t("video.mode")}
            disabled={locked}
            value={mode}
            options={modes.map((value) => ({
              value,
              label: t(`video.modes.${value}`),
              icon: value === "text" ? TextTIcon : VIDEO_INPUT_MODE_ICONS[value],
            }))}
            onChange={(value) =>
              updateVideo(
                clampNodeFlowVideoSettings(videoSettings.model, { ...videoSettings, mode: value }),
              )
            }
          />
        </div>
      )}
      {visible && framePlan?.mode === "start-end" && (
        <StartEndFrameRow
          refs={images.slice(0, 2).map(toReferenceImage)}
          disabled={locked}
          requireStartFirst
          onRemove={ui.onDeleteEdge}
          onUpload={upload ?? pick}
          onPickFromCanvas={pick}
          onSwap={() => {
            const [first, second] = images;
            if (first && second) ui.onReorderReferences(node.id, first.edgeId, second.edgeId);
          }}
        />
      )}
      {visible && (isImage || mode === "reference" || framePlan?.mode === "first-frame") && (
        <NodeFlowReferenceStrip
          references={mode === "first-frame" && !isImage ? images : references}
          maxRefs={!isImage && mode === "first-frame" ? 1 : undefined}
          disabled={locked}
          onAdd={pick}
          onUpload={upload}
          onRemove={ui.onDeleteEdge}
          onReorder={(activeEdgeId, overEdgeId) =>
            ui.onReorderReferences(node.id, activeEdgeId, overEdgeId)
          }
        />
      )}
      <ComposerPromptWell>
        <NodeFlowPromptEditor
          nodeId={node.id}
          prompt={displayedDraft.prompt}
          promptParts={displayedDraft.promptParts}
          references={references}
          disabled={locked}
          visible={visible}
          ariaLabel={t(isImage ? "composer.imagePrompt" : "composer.videoPrompt")}
          placeholder={t(isImage ? "composer.imagePlaceholder" : "composer.videoPlaceholder")}
          onChange={(draft) => ui.onUpdateNode(node.id, { draft: { ...node.draft, ...draft } })}
          onUncommittedDraftChange={ui.onUncommittedDraftChange}
          onSubmit={submit}
          onCreateSubject={ui.onOpenSubjectCreate}
        />
      </ComposerPromptWell>
      {(notes.length > 0 || composerError) && (
        <div className="grid gap-1 px-3.5 pt-1 text-xs leading-relaxed text-muted-foreground">
          {notes.map((note) => (
            <p key={note} data-composer-note>
              {note}
            </p>
          ))}
          {composerError && (
            <p
              role="alert"
              className="break-words text-destructive"
              data-run-error-code={lifecycle.errorCode ?? undefined}
            >
              {composerError}
            </p>
          )}
          {keyNeed ? (
            <div className="my-1 flex flex-wrap gap-2 empty:hidden">
              <AddApiKeyButton need={keyNeed} className="h-7" />
            </div>
          ) : null}
        </div>
      )}
      {visible && (
        <ComposerFooter>
          {isImage && imageParametersSettings ? (
            <>
              <NodeFlowImageSettings
                settings={imageParametersSettings}
                count={displayedDraft.count}
                outputCount={preview.value?.numberOfImages ?? displayedDraft.count}
                hasReferenceImages={projectedPrompt.referenceImages.length > 0}
                disabled={locked}
                batchResultMode={batchResultMode}
                onChange={(patch) => ui.onUpdateImageDraft(node.id, patch)}
                onNegativePromptChange={(negativePrompt) => {
                  // Legacy nodes have no stored image draft; seed the real defaults. The own
                  // (possibly undefined) negativePrompt key tells the editor to clear the field.
                  const image = {
                    ...(displayedDraft.image ?? getNodeFlowImageDraftSettings(node)),
                    negativePrompt,
                  };
                  ui.onUpdateImageDraft(node.id, { image });
                }}
                onBatchResultModeChange={changeNodeFlowBatchResultMode}
              />
              <span className="flex-1" />
              <NodeFlowImageModelSelector
                nodeId={node.id}
                model={imageModel}
                count={displayedDraft.count}
                currentMicroUsd={microUsd}
                referenceImageCount={projectedPrompt.referenceImages.length}
                disabled={locked}
              />
            </>
          ) : (
            <NodeFlowVideoControls
              nodeId={node.id}
              settings={videoSettings}
              mediaInputs={inputs}
              assetReferenceUrls={assetReferenceUrls}
              inputs={{
                images: videoImageCount,
                clips: inputs.filter(
                  (input) => input.mediaType === "video" || input.mediaType === "audio",
                ).length,
              }}
              disabled={locked}
              onChange={updateVideo}
            />
          )}
          {(cancellable || cancelling) && !recovering ? (
            <ComposerSubmit
              kind="stop"
              label={t("cancelRun")}
              disabled={ui.disabled || cancelling}
              onClick={() => ui.onCancel(node.id)}
            />
          ) : (
            <ComposerSubmit
              kind={recovering ? "recover" : "run"}
              label={submitLabel}
              price={estimate && microUsd !== null ? costLabel(microUsd) : null}
              disabled={runDisabled}
              busy={nodeSubmitting && !active}
              onClick={submit}
            />
          )}
        </ComposerFooter>
      )}
    </div>
  );
}
