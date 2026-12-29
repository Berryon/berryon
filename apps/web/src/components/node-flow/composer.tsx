import { ArrowClockwiseIcon, StopIcon } from "@phosphor-icons/react";
import {
  getImageModelConfig,
  getVideoModelConfig,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
} from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { Button } from "@/components/ui/button";
import { env } from "@/env";
import { getApiKeyNeed } from "@/lib/api-keys";
import { useCostLabel } from "@/lib/billing-display";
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
  getNodeFlowRunLifecycle,
  type NodeFlowRunLifecycleKind,
} from "@/lib/node-flow-run-lifecycle";
import { getNodeFlowVideoFramePlan } from "@/lib/node-flow-video-frames";
import {
  changeNodeFlowBatchResultMode,
  useNodeFlowBatchResultMode,
} from "@/pages/node-flow/use-node-flow-batch-result-mode";
import { useNodeFlowUI } from "./context";
import { FlowIcon } from "./flow-icons";
import { NodeFlowImageModelSelector } from "./image-model-selector";
import {
  NodeFlowImageParameters,
  NodeFlowImageQuantity,
  NodeFlowNegativePrompt,
} from "./image-parameters";
import { getNodeFlowVideoPresentation } from "./node-flow-video-presentation";
import { NodeFlowPromptEditor } from "./prompt-editor";
import { NodeFlowReferenceStrip } from "./reference-strip";
import { NodeFlowVideoControls } from "./video-controls";
import { VideoFrameStrip } from "./video-frame-strip";
import { NodeFlowViewportClamp } from "./viewport-clamp";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./composer-controls.css";

export function NodeFlowComposer({
  node,
  visible = true,
}: {
  node: NodeFlowNode;
  visible?: boolean;
}) {
  // Only image and video nodes generate here; text and audio have their own editors.
  if (node.type !== "image" && node.type !== "video") return null;
  return (
    <NodeFlowViewportClamp>
      <MediaComposer node={node} visible={visible} />
    </NodeFlowViewportClamp>
  );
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
  const costLabel = useCostLabel("approval");
  const batchResultMode = useNodeFlowBatchResultMode();
  const ui = useNodeFlowUI();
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
  const [promptVisualEmpty, setPromptVisualEmpty] = useState(() => !displayedDraft.prompt);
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
  const imageModelConfig = getImageModelConfig(imageModel);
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
  else if (preview.error) hint = t(preview.error);
  else if (nodeSubmitting && !active) hint = t("runBusy");
  const unavailableQuote = isImage
    ? t("invalidImageParameters")
    : (hint ?? t("invalidVideoParameters"));
  const estimate = env.VITE_SELF_HOST_MODE
    ? null
    : microUsd === null
      ? unavailableQuote
      : t("composer.estimate", { cost: costLabel(microUsd) });
  const submitLabel = estimate ? `${runLabel} · ${estimate}` : runLabel;
  const submitIcon = recovering ? (
    <ArrowClockwiseIcon aria-hidden />
  ) : (
    <FlowIcon name="run-submit" />
  );
  if (
    (run?.request.kind === "image-edit" || run?.request.kind === "video-edit") &&
    lifecycle.kind !== "succeeded"
  ) {
    const cost = costLabel(run.request.approvedMicroUsd);
    return (
      <div
        ref={nodeFlowWheelGuard}
        className="nf-composer nodrag nopan nowheel"
        style={{ minHeight: 0 }}
        data-node-id={node.id}
        data-run-status={lifecycle.kind}
      >
        <div className="flex flex-wrap items-center gap-3 p-4 text-sm">
          <strong>
            {run.request.kind === "video-edit"
              ? t(`videoTools.${run.request.input.tool}`)
              : t(`aiEdit.${run.request.operation}`)}
          </strong>
          {cost && <span>{cost}</span>}
          {lifecycle.labelKey && (
            <span className="text-muted-foreground">{t(lifecycle.labelKey)}</span>
          )}
          {cancellable && (
            <Button
              className="ml-auto"
              variant="outline"
              disabled={ui.disabled}
              onClick={() => ui.onCancel(node.id)}
            >
              {t("cancelRun")}
            </Button>
          )}
          {lifecycle.canRetry && (
            <Button
              className="ml-auto"
              disabled={ui.disabled || nodeSubmitting}
              onClick={() => ui.onRetryImageEdit?.(node.id, run.id)}
            >
              {t(recovering ? "recoverSubmission" : "retry")}
            </Button>
          )}
          {lifecycle.error && (
            <span role="alert" className="w-full break-words text-destructive">
              {lifecycle.error}
            </span>
          )}
          {keyNeed ? <AddApiKeyButton need={keyNeed} className="h-7" /> : null}
        </div>
      </div>
    );
  }
  const submit = (
    <Button
      type="button"
      className={isImage ? "nf-image-run-submit" : "nf-composer-run"}
      disabled={runDisabled}
      aria-label={submitLabel}
      title={submitLabel}
      onClick={() =>
        ui.onRun(node.id, env.VITE_SELF_HOST_MODE ? undefined : (microUsd ?? undefined))
      }
    >
      {isImage ? (
        submitIcon
      ) : (
        <>
          {estimate ? (
            <>
              <FlowIcon name="run-credits" />
              <span>{microUsd === null ? "—" : costLabel(microUsd)}</span>
            </>
          ) : (
            <span>{runLabel}</span>
          )}
          <span className="nf-composer-submit">{submitIcon}</span>
        </>
      )}
    </Button>
  );

  return (
    <div
      ref={nodeFlowWheelGuard}
      className="nf-composer nodrag nopan nowheel"
      data-node-id={node.id}
      data-run-status={lifecycle.kind}
      data-run-error-code={lifecycle.errorCode ?? undefined}
      data-video-mode={isImage ? undefined : videoSettings.mode}
      data-video-audio={!isImage && videoSupportsAudio ? String(videoAudio) : undefined}
    >
      {visible && (isImage || framePlan?.mode === "reference") && (
        <NodeFlowReferenceStrip
          references={references}
          disabled={locked}
          onAdd={() => ui.onPickReference(node.id)}
          onRemove={ui.onDeleteEdge}
          onReorder={(activeEdgeId, overEdgeId) =>
            ui.onReorderReferences(node.id, activeEdgeId, overEdgeId)
          }
        />
      )}
      {visible &&
        !isImage &&
        framePlan &&
        (framePlan.mode === "first-frame" || framePlan.mode === "start-end") && (
          <VideoFrameStrip
            plan={framePlan}
            disabled={locked}
            onAddFirst={() => ui.onPickReference(node.id)}
            onAddEnd={() => ui.onPickReference(node.id)}
            onRemove={ui.onDeleteEdge}
            onSwap={() => {
              const [first, second] = framePlan?.slots ?? [];
              if (first && second) ui.onReorderReferences(node.id, first.edgeId, second.edgeId);
            }}
          />
        )}
      <div className="nf-composer-prompt-wrap">
        <NodeFlowPromptEditor
          nodeId={node.id}
          prompt={displayedDraft.prompt}
          promptParts={displayedDraft.promptParts}
          references={references}
          disabled={locked}
          visible={visible}
          ariaLabel={t(isImage ? "composer.imagePrompt" : "composer.videoPrompt")}
          onChange={(draft) => ui.onUpdateNode(node.id, { draft: { ...node.draft, ...draft } })}
          onUncommittedDraftChange={ui.onUncommittedDraftChange}
          onVisualEmptyChange={setPromptVisualEmpty}
          onCreateSubject={ui.onOpenSubjectCreate}
        />
        {promptVisualEmpty && !displayedDraft.prompt && (
          <span
            className="nf-composer-prompt-placeholder"
            data-references={references.length > 0 || undefined}
            aria-hidden
          >
            {references.length ? (
              <>
                <span>{t("p2.referencePromptStart")}</span>
                <kbd>@</kbd>
                <span>{t("p2.referencePromptMiddle")}</span>
                <kbd>/</kbd>
                <span>{t("p2.referencePromptEnd")}</span>
              </>
            ) : (
              t("p1.promptPlaceholder")
            )}
          </span>
        )}
      </div>
      {visible && (
        <div className={`nf-composer-footer${isImage ? " nf-image-footer" : ""}`}>
          <div className="nf-composer-footer-left">
            {isImage ? (
              <NodeFlowImageModelSelector
                nodeId={node.id}
                model={imageModel}
                count={displayedDraft.count}
                currentMicroUsd={microUsd}
                referenceImageCount={projectedPrompt.referenceImages.length}
                disabled={locked}
              />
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
                onChange={(settings) =>
                  ui.onUpdateNode(node.id, { draft: { ...node.draft, video: settings } })
                }
              />
            )}
            {isImage && <span className="nf-tool-divider" />}
            {imageParametersSettings && (
              <NodeFlowImageParameters
                settings={imageParametersSettings}
                disabled={locked}
                onChange={(image) => ui.onUpdateImageDraft(node.id, { image })}
              />
            )}
            {isImage && (
              <NodeFlowNegativePrompt
                value={displayedDraft.image?.negativePrompt}
                disabled={locked}
                onChange={(negativePrompt) => {
                  // Legacy nodes have no stored image draft; seed the real defaults. The own
                  // (possibly undefined) negativePrompt key tells the editor to clear the field.
                  const image = {
                    ...(displayedDraft.image ?? getNodeFlowImageDraftSettings(node)),
                    negativePrompt,
                  };
                  ui.onUpdateImageDraft(node.id, { image });
                }}
              />
            )}
          </div>
          <span className="nf-composer-footer-space" />
          <div className="nf-composer-footer-right">
            <div className="nf-composer-run-group">
              {isImage && (
                <NodeFlowImageQuantity
                  count={
                    (preview.value?.numberOfImages ??
                      displayedDraft.count) as NodeFlowNode["draft"]["count"]
                  }
                  disabled={locked}
                  quantityDisabled={
                    !imageModelConfig.supportsN || !!imageModelConfig.fixedOutputCount
                  }
                  batchResultMode={batchResultMode}
                  onChange={(count) => ui.onUpdateImageDraft(node.id, { count })}
                  onBatchResultModeChange={changeNodeFlowBatchResultMode}
                />
              )}
              {(cancellable || cancelling) && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="nf-composer-cancel"
                  title={t("cancelRun")}
                  aria-label={t("cancelRun")}
                  disabled={ui.disabled || cancelling}
                  onClick={() => ui.onCancel(node.id)}
                >
                  <StopIcon aria-hidden />
                </Button>
              )}
              {isImage ? (
                <div className="nf-image-run-control">
                  {estimate && (
                    <span className="nf-image-run-quote" title={estimate}>
                      <FlowIcon name="run-credits" />
                      <span>{microUsd === null ? "—" : costLabel(microUsd)}</span>
                    </span>
                  )}
                  {submit}
                </div>
              ) : (
                submit
              )}
            </div>
          </div>
        </div>
      )}
      {hint && <p className="nf-composer-hint">{hint}</p>}
      {recovering && (
        <p className="nf-composer-hint" data-recovery-hint="true">
          {t("unknownRecoverHint")}
        </p>
      )}
      {cancelling && (
        <p className="nf-composer-hint" data-cancel-pending-hint="true">
          {t("cancelRequested")}
        </p>
      )}
      {lifecycle.partial && (
        <p className="nf-composer-hint" data-run-partial-hint="true">
          {t("partialResultHint", {
            count: lifecycle.resultCount,
            requested: lifecycle.requestedCount,
          })}
        </p>
      )}
      {lifecycle.error && (
        <p
          role="alert"
          className="nf-composer-error"
          data-run-error-code={lifecycle.errorCode ?? undefined}
        >
          {lifecycle.error}
        </p>
      )}
      {keyNeed ? <AddApiKeyButton need={keyNeed} className="mx-3 my-2 h-7 self-start" /> : null}
      {ui.pollingError && active && (
        <p role="alert" className="nf-composer-hint">
          {t("pollFailed")}
        </p>
      )}
    </div>
  );
}
