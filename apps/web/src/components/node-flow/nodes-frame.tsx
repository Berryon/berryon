import {
  ImageIcon,
  PlaylistIcon,
  TextTIcon,
  VideoCameraIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import type { NodeFlowNode } from "@repo/shared";
import { useStore } from "@xyflow/react";
import type { ComponentProps, ReactNode } from "react";
import {
  MediaLabelDimensions,
  mediaLabelColor,
  zoomStable,
} from "@/components/canvas/media-label-view";
import { cn } from "@/lib/utils";

export const NODE_TITLE_ICONS = {
  image: ImageIcon,
  video: VideoCameraIcon,
  text: TextTIcon,
  audio: WaveformIcon,
  playlist: PlaylistIcon,
} as const;

export function NodeFlowFrame({
  type,
  label,
  labelHidden = false,
  media,
  size,
  selected,
  className,
  children,
  ...section
}: ComponentProps<"section"> & {
  type: NodeFlowNode["type"];
  label: ReactNode;
  labelHidden?: boolean;
  media: { width?: number; height?: number } | null;
  size: { width: number; height: number };
  selected: boolean;
}) {
  const roomForDimensions = useStore((state) => size.width * state.transform[2] >= 200);
  const isMedia = type === "image" || type === "video";
  return (
    <section
      className={cn(
        "group/node relative rounded-xl text-foreground outline",
        "fade-in zoom-in-95 animate-in duration-200 motion-reduce:animate-none",
        "[.nf-node-exiting_&]:fade-out [.nf-node-exiting_&]:zoom-out-95 [.nf-node-exiting_&]:pointer-events-none [.nf-node-exiting_&]:animate-out [.nf-node-exiting_&]:fill-mode-forwards",
        selected && "outline-foreground/85",
        !selected && isMedia && "outline-transparent hover:outline-foreground/35",
        !selected && !isMedia && "outline-border hover:outline-foreground/35",
        !isMedia && "bg-card",
        className,
      )}
      style={{ ...size, outlineWidth: zoomStable(selected ? 2 : 1) }}
      {...section}
    >
      <header
        className={cn(
          "absolute bottom-full left-0 z-10 flex w-full items-center justify-between",
          labelHidden && "invisible",
        )}
        style={{ gap: zoomStable(8) }}
      >
        {label}
        {media?.width && media.height && roomForDimensions && (
          <span className={cn("shrink-0", !selected && "hidden group-hover/node:block")}>
            <MediaLabelDimensions
              value={`${media.width} × ${media.height}`}
              color={mediaLabelColor(selected)}
            />
          </span>
        )}
      </header>
      {children}
    </section>
  );
}
