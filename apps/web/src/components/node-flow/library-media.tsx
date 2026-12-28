import { type DragEvent as ReactDragEvent, type ReactNode, useEffect, useRef } from "react";
import { MediaThumbnail } from "@/components/common/media-thumbnail";

export type DropPoint = { x: number; y: number };

export function LibraryMedia({
  src,
  cover,
  mediaType,
  label,
  disabled,
  onInsert,
  children,
}: {
  src: string;
  cover?: string | null;
  mediaType: string;
  label: string;
  disabled?: boolean;
  onInsert: (position?: DropPoint) => void;
  children?: ReactNode;
}) {
  const drag = useRef<AbortController | null>(null);
  const latest = useRef({ disabled, onInsert });
  latest.current = { disabled, onInsert };
  useEffect(() => () => drag.current?.abort(), []);
  const start = (event: ReactDragEvent<HTMLButtonElement>) => {
    const canvas = event.currentTarget.closest(".node-flow-canvas")?.querySelector(".react-flow");
    if (!canvas || disabled) {
      event.preventDefault();
      return;
    }
    drag.current?.abort();
    const controller = new AbortController();
    drag.current = controller;
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-berryon-flow-media", "insert");
    const accept = (e: Event) => {
      if (
        !(e instanceof DragEvent) ||
        !e.dataTransfer?.types.includes("application/x-berryon-flow-media")
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "copy";
      if (e.type === "drop") {
        controller.abort();
        if (!latest.current.disabled) latest.current.onInsert({ x: e.clientX, y: e.clientY });
      }
    };
    for (const name of ["dragover", "drop"])
      canvas.addEventListener(name, accept, { capture: true, signal: controller.signal });
  };
  return (
    <button
      type="button"
      disabled={disabled}
      draggable={!disabled}
      title={label}
      aria-label={label}
      onDragStart={start}
      onDragEnd={() => drag.current?.abort()}
      onClick={() => onInsert()}
      className="relative block aspect-square w-full overflow-hidden rounded-lg bg-muted/50 hover:ring-2 hover:ring-foreground/25 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
    >
      <MediaThumbnail
        src={src}
        coverSrc={cover ?? undefined}
        mediaType={mediaType}
        imagePreset="previewSmall"
        videoPreset="small"
        alt=""
        loading="lazy"
        className="pointer-events-none size-full object-cover"
      />
      {children}
    </button>
  );
}
