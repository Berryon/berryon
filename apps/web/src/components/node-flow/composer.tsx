import { ArrowClockwiseIcon, StopIcon } from "@phosphor-icons/react";
import {
  getImageModelConfig,
  getVideoModelConfig,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
  quoteVideoCredits,
} from "@repo/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  FLOW_IMAGE_MODEL,
  getNodeFlowInputs,
  getNodeFlowRun,
  isNodeFlowNodeLocked,
  isNodeFlowRunActive,
} from "@/lib/node-flow";
import {
  getNodeFlowImageDraftSettings,
  resolveNodeFlowImageGeneration,
  uniqueNodeFlowImageReferenceUrls,
} from "@/lib/node-flow-image-settings";
import {
  getNodeFlowReferences,
  type NodeFlowReference,
  projectNodeFlowImagePrompt,
} from "@/lib/node-flow-references";
import {
  getNodeFlowRunLifecycle,
  type NodeFlowRunLifecycleKind,
} from "@/lib/node-flow-run-lifecycle";
import { getNodeFlowVideoFramePlan } from "@/lib/node-flow-video-frames";
import { resolveNodeFlowVideoGeneration } from "@/lib/node-flow-video-settings";
import {
  changeNodeFlowBatchResultMode,
  useNodeFlowBatchResultMode,
} from "@/pages/node-flow/use-node-flow-batch-result-mode";
import { useNodeFlowUI } from "./context";
import { NodeFlowImageModelSelector } from "./image-model-selector";
import {
  NodeFlowImageQuantity,
  NodeFlowNegativePrompt,
  NodeFlowSeedreamParameters,
} from "./image-parameters";
import { getNodeFlowVideoPresentation } from "./node-flow-video-presentation";
import { NodeFlowPromptEditor } from "./prompt-editor";
import { FlowIcon } from "./reference-icons";
import { NodeFlowReferenceStrip } from "./reference-strip";
import { NodeFlowVideoControls } from "./video-controls";
import { VideoFrameStrip } from "./video-frame-strip";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./composer-controls.css";

export function NodeFlowComposer({
  node,
  visible = true,
}: {
  node: NodeFlowNode;
  visible?: boolean;
}) {
  if (node.type === "image" || node.type === "video")
    return <MediaComposer node={node} visible={visible} />;
  return visible ? <UnavailableComposer node={node} /> : null;
}

// The run button keeps the primary generation label until a finished run can be retried. A
// succeeded run stays "Generate" because asking for another batch is a fresh request, not a retry.
const RETRY_RUN_KINDS: ReadonlySet<NodeFlowRunLifecycleKind> = new Set([
  "failed",
  "cancelled",
  "partial",
]);

function imageGenerationPreview(
  node: Pick<NodeFlowNode, "draft">,
  references: readonly NodeFlowReference[],
  frozenReferenceImages?: readonly string[],
) {
  try {
    const images =
      frozenReferenceImages ?? projectNodeFlowImagePrompt(node.draft, references).referenceImages;
    return {
      value: resolveNodeFlowImageGeneration(node, uniqueNodeFlowImageReferenceUrls(images).length),
      error: null,
    };
  } catch (error) {
    return {
      value: null,
      error: error instanceof Error ? error.message : "invalidImageParameters",
    };
  }
}

function videoGenerationPreview(
  node: Pick<NodeFlowNode, "draft">,
  inputs: Parameters<typeof resolveNodeFlowVideoGeneration>[1],
) {
  try {
    return { value: resolveNodeFlowVideoGeneration(node, inputs), error: null };
  } catch (error) {
    return {
      value: null,
      error: error instanceof Error ? error.message : "invalidVideoParameters",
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

function UnavailableComposer({ node }: { node: NodeFlowNode }) {
  const { t } = useTranslation("nodeFlow");
  return (
    <div ref={nodeFlowWheelGuard} className="nf-composer nodrag nopan nowheel">
      <div className="nf-composer-references">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-composer-action"
          disabled
          aria-label={t("composer.references")}
        >
          <FlowIcon name="composer-add-reference" />
        </Button>
      </div>
      <Textarea
        disabled
        className="nf-composer-prompt"
        aria-label={t(`p1.${node.type}Prompt`)}
        placeholder={t(`p1.${node.type}Prompt`)}
      />
      <div className="nf-composer-footer">
        <span className="nf-composer-footer-space" />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-composer-voice"
          disabled
          aria-label={t("p1.voiceInput")}
        >
          <FlowIcon name="voice-input" />
        </Button>
        <Button className="nf-composer-run" disabled aria-label={t("composer.run")}>
          <FlowIcon name="run-submit" />
        </Button>
      </div>
    </div>
  );
}

function MediaComposer({ node, visible }: { node: NodeFlowNode; visible: boolean }) {
  const { t } = useTranslation("nodeFlow");
  const batchResultMode = useNodeFlowBatchResultMode();
  const ui = useNodeFlowUI();
  const lifecycle = getNodeFlowRunLifecycle(ui.document, node.id);
  const promptId = useId();
  const run = getNodeFlowRun(ui.document, node.id);
  const active = isNodeFlowRunActive(run);
  const inputs = active && run ? run.inputs : getNodeFlowInputs(ui.document, node.id);
  const references: NodeFlowReference[] =
    active && run
      ? run.inputs.map((input, index) => ({
          edgeId: `frozen-${input.nodeId}`,
          nodeId: input.nodeId,
          title: ui.document.nodes.find((source) => source.id === input.nodeId)?.title ?? "",
          type: "image",
          media: input.media,
          number: index + 1,
        }))
      : getNodeFlowReferences(ui.document, node.id);
  const locked = ui.disabled || isNodeFlowNodeLocked(ui.document, node.id);
  const recovering = lifecycle.kind === "unknown";
  const cancelling = lifecycle.kind === "cancelling";
  const isImage = node.type === "image";
  const frozenVideo = active && run?.request.kind === "video" ? run.request.input : null;
  const video = getNodeFlowVideoPresentation(
    node,
    run,
    references.filter((reference) => reference.type === "image").length,
  );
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
  const videoPreview = !isImage && !frozenVideo ? videoGenerationPreview(node, inputs) : null;
  const frozenImage = active && run?.request.kind === "image" ? run.request.input : null;
  const displayedDraft: NodeFlowNode["draft"] = frozenImage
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
    : { ...node.draft, prompt: isImage ? node.draft.prompt : video.prompt };
  const imagePreview = isImage
    ? imageGenerationPreview(
        { draft: displayedDraft },
        references,
        frozenImage ? (frozenImage.referenceImages ?? []) : undefined,
      )
    : null;
  const imageModel = displayedDraft.image?.model ?? FLOW_IMAGE_MODEL;
  const imageModelConfig = getImageModelConfig(imageModel);
  const seedreamSettings =
    isImage &&
    displayedDraft.image &&
    (imageModel === "seedream-5-lite" || imageModel === "seedream-5-pro")
      ? displayedDraft.image
      : null;
  const hasMissingInput = inputs.length !== references.length;
  const hasUnsupportedInput =
    references.some((reference) => reference.type !== "image") ||
    (!isImage && video.unsupportedAssets);
  const invalidInput =
    hasUnsupportedInput ||
    hasMissingInput ||
    (isImage ? !!imagePreview?.error : !!videoPreview?.error);
  const videoQuoteInput = frozenVideo ?? videoPreview?.value?.input;
  let credits = isImage ? (imagePreview?.value?.credits ?? null) : null;
  if (!isImage && videoQuoteInput)
    credits = quoteVideoCredits({
      modelId: videoQuoteInput.model,
      duration: videoQuoteInput.duration,
      resolution: videoQuoteInput.resolution,
    }).finalCredits;
  const cancellable = lifecycle.canCancel;
  const runDisabled =
    ui.disabled ||
    (!recovering && (ui.busy || active || invalidInput || !node.draft.prompt.trim()));
  let runLabel = t("composer.run");
  if (RETRY_RUN_KINDS.has(lifecycle.kind)) runLabel = t("retry");
  if (recovering) runLabel = t("recoverSubmission");
  let hint: string | null = null;
  if (hasUnsupportedInput) hint = t("unsupportedInputType");
  else if (hasMissingInput) hint = t("composer.waitingForInput");
  else if (videoPreview?.error) hint = t(videoPreview.error);
  else if (imagePreview?.error) hint = t(imagePreview.error);
  else if (ui.busy && !active) hint = t("runBusy");
  const unavailableQuote = isImage
    ? t("invalidImageParameters")
    : (hint ?? t("invalidVideoParameters"));
  const estimate = credits === null ? unavailableQuote : t("composer.estimate", { count: credits });
  const submitIcon = recovering ? (
    <ArrowClockwiseIcon aria-hidden />
  ) : (
    <FlowIcon name="run-submit" />
  );
  const submit = (
    <Button
      type="button"
      className={isImage ? "nf-image-run-submit" : "nf-composer-run"}
      disabled={runDisabled}
      aria-label={`${runLabel} · ${estimate}`}
      title={`${runLabel} · ${estimate}`}
      onClick={() => ui.onRun(node.id)}
    >
      {isImage ? (
        submitIcon
      ) : (
        <>
          <FlowIcon name="run-credits" />
          <span>{credits ?? "—"}</span>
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
        {isImage ? (
          <NodeFlowPromptEditor
            nodeId={node.id}
            prompt={displayedDraft.prompt}
            promptParts={displayedDraft.promptParts}
            references={references}
            disabled={locked}
            visible={visible}
            ariaLabel={t("composer.imagePrompt")}
            onChange={(draft) => ui.onUpdateNode(node.id, { draft: { ...node.draft, ...draft } })}
            onUncommittedDraftChange={ui.onUncommittedDraftChange}
            onCreateSubject={ui.onOpenSubjectCreate}
          />
        ) : (
          <Textarea
            id={promptId}
            maxLength={12_000}
            value={displayedDraft.prompt}
            disabled={locked || !visible}
            aria-label={t("composer.videoPrompt")}
            onChange={(event) =>
              ui.onUpdateNode(node.id, {
                draft: { ...node.draft, prompt: event.target.value, promptParts: undefined },
              })
            }
            className="nf-composer-prompt nodrag nopan nowheel"
          />
        )}
        {!displayedDraft.prompt && (
          <span
            className="nf-composer-prompt-placeholder"
            data-references={(isImage && references.length > 0) || undefined}
            aria-hidden
          >
            {isImage && references.length ? (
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
                disabled={locked}
              />
            ) : (
              <NodeFlowVideoControls
                settings={videoSettings}
                disabled={locked}
                planTier={ui.planTier}
                onChange={(settings) =>
                  ui.onUpdateNode(node.id, { draft: { ...node.draft, video: settings } })
                }
              />
            )}
            {isImage && <span className="nf-tool-divider" />}
            {seedreamSettings ? (
              <NodeFlowSeedreamParameters
                settings={seedreamSettings}
                disabled={locked}
                onChange={(image) => ui.onUpdateImageDraft(node.id, { image })}
              />
            ) : (
              isImage && (
                <span className="nf-composer-parameters">
                  {displayedDraft.image?.aspectRatio ?? "16:9"}
                  {isImage && displayedDraft.image && ` · ${displayedDraft.image.imageSize}`}
                </span>
              )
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
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="nf-composer-voice"
              disabled
              aria-label={t("p1.voiceInput")}
              title={t("p1.voiceInput")}
            >
              <FlowIcon name="voice-input" />
            </Button>
            <span className="nf-tool-divider" />
            <div className="nf-composer-run-group">
              {isImage && (
                <NodeFlowImageQuantity
                  count={
                    (imagePreview?.value?.input.numberOfImages ??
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
                  <span className="nf-image-run-quote" title={estimate}>
                    <FlowIcon name="run-credits" />
                    <span>{credits ?? "—"}</span>
                  </span>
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
      {ui.pollingError && active && (
        <p role="alert" className="nf-composer-hint">
          {t("pollFailed")}
        </p>
      )}
    </div>
  );
}
