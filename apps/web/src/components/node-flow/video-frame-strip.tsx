import { ArrowsLeftRightIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import type {
  NodeFlowVideoFramePlan,
  NodeFlowVideoFrameRole,
  NodeFlowVideoFrameSlot,
} from "@/lib/node-flow-video-frames";
import { isComposingKey } from "./ime-keyboard";
import { FlowIcon } from "./reference-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";

export interface VideoFrameStripProps {
  plan: NodeFlowVideoFramePlan;
  disabled: boolean;
  onAddFirst: () => void;
  onAddEnd: () => void;
  onRemove: (edgeId: string) => void;
  onSwap: () => void;
}

/**
 * VI04: labelled first/end frame slots for the video modes that consume ordered frames. The
 * planner owns which slots exist and whether an action is available; this strip only renders the
 * plan and forwards the per-slot action so the canvas owner keeps edge/order authority.
 */
export function VideoFrameStrip({
  plan,
  disabled,
  onAddFirst,
  onAddEnd,
  onRemove,
  onSwap,
}: VideoFrameStripProps) {
  const { t } = useTranslation("nodeFlow");
  const slotLabel = (role: NodeFlowVideoFrameRole) =>
    t(role === "first" ? "video.firstFrame" : "video.endFrame");
  return (
    <section
      ref={nodeFlowWheelGuard}
      aria-label={t("video.frames")}
      className="nf-reference-strip nodrag nopan nowheel"
      data-video-frame-count={plan.slots.length}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDownCapture={(event) => {
        if (isComposingKey(event.nativeEvent)) event.stopPropagation();
      }}
    >
      <div className="nf-reference-strip-main">
        {plan.canAddFirst && (
          <AddFrameSlot
            frameRole="first"
            label={slotLabel("first")}
            disabled={disabled}
            onAdd={onAddFirst}
          />
        )}
        {plan.slots.map((slot) => (
          <FilledFrameSlot
            key={slot.role}
            slot={slot}
            label={slotLabel(slot.role)}
            disabled={disabled}
            onRemove={onRemove}
          />
        ))}
        {plan.canAddEnd && (
          <AddFrameSlot
            frameRole="end"
            label={slotLabel("end")}
            disabled={disabled}
            onAdd={onAddEnd}
          />
        )}
        {plan.canSwap && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="nf-reference-strip-control"
            disabled={disabled}
            data-video-frame-action="swap"
            aria-label={t("video.swapFrames")}
            title={t("video.swapFrames")}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              if (!disabled) onSwap();
            }}
          >
            <ArrowsLeftRightIcon aria-hidden />
          </Button>
        )}
      </div>
    </section>
  );
}

function FilledFrameSlot({
  slot,
  label,
  disabled,
  onRemove,
}: {
  slot: NodeFlowVideoFrameSlot;
  label: string;
  disabled: boolean;
  onRemove: (edgeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const title = slot.title || label;
  return (
    // biome-ignore lint/a11y/useSemanticElements: labelled slot group in a toolbar strip; not a form.
    <div
      role="group"
      aria-label={label}
      className="nf-video-frame-slot"
      data-frame-role={slot.role}
      data-filled={String(slot.media !== null)}
    >
      <span className="nf-video-frame-label">{label}</span>
      <div className="nf-reference-strip-item">
        <div className="nf-reference-strip-thumbnail" title={title}>
          {slot.media ? (
            <CdnImage src={slot.media.url} alt="" draggable={false} />
          ) : (
            <FlowIcon name="composer-add-reference" />
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-reference-strip-remove"
          disabled={disabled}
          data-video-frame-remove={slot.role}
          aria-label={t("video.removeFrame", { frame: label })}
          title={t("video.removeFrame", { frame: label })}
          onPointerDown={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation();
            if (!disabled) onRemove(slot.edgeId);
          }}
        >
          <XIcon aria-hidden />
        </Button>
      </div>
    </div>
  );
}

function AddFrameSlot({
  frameRole,
  label,
  disabled,
  onAdd,
}: {
  frameRole: NodeFlowVideoFrameRole;
  label: string;
  disabled: boolean;
  onAdd: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const action = t(frameRole === "first" ? "video.addFirstFrame" : "video.addEndFrame");
  return (
    // biome-ignore lint/a11y/useSemanticElements: labelled slot group in a toolbar strip; not a form.
    <div
      role="group"
      aria-label={label}
      className="nf-video-frame-slot"
      data-frame-role={frameRole}
      data-filled="false"
    >
      <span className="nf-video-frame-label">{label}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="nf-reference-strip-control"
        disabled={disabled}
        data-video-frame-add={frameRole}
        aria-label={action}
        title={action}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.stopPropagation();
          if (!disabled) onAdd();
        }}
      >
        <PlusIcon aria-hidden />
      </Button>
    </div>
  );
}
