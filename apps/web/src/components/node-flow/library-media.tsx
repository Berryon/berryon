import { ImageIcon, PlusIcon, VideoCameraIcon } from "@phosphor-icons/react";
import {
  type DragEvent as ReactDragEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { cn } from "@/lib/utils";

export type DropPoint = { x: number; y: number };

export function LibraryThumbnail({
  src,
  cover,
  mediaType,
  className,
  small = false,
}: {
  src: string;
  cover?: string | null;
  mediaType: string;
  className?: string;
  small?: boolean;
}) {
  const video = mediaType === "video";
  const Icon = video ? VideoCameraIcon : ImageIcon;
  const [nearby, setNearby] = useState(!video);
  const frame = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const target = frame.current;
    if (!target || !video) return;
    if (!target.getBoundingClientRect().height || typeof IntersectionObserver === "undefined") {
      setNearby(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), {
      rootMargin: "300px",
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [video]);
  const show = (event: React.SyntheticEvent<HTMLSpanElement>) => {
    const item = event.target;
    if (
      item instanceof HTMLImageElement ||
      (item instanceof HTMLVideoElement && !item.seeking && item.readyState >= 2)
    )
      item.dataset.ready = "true";
  };
  return (
    <span
      ref={frame}
      aria-hidden="true"
      className={cn(
        "pointer-events-none relative grid size-full place-items-center overflow-hidden bg-muted text-muted-foreground",
        className,
      )}
      onLoadCapture={show}
      onLoadedDataCapture={show}
      onSeekedCapture={show}
      onCanPlayCapture={show}
    >
      <Icon className={small ? "size-4" : "size-6"} />
      {(!video || nearby) && (
        <MediaThumbnail
          key={JSON.stringify([src, cover, mediaType])}
          src={src}
          coverSrc={cover ?? undefined}
          mediaType={mediaType}
          imagePreset={small ? "thumb" : "previewSmall"}
          videoPreset={small ? "thumb" : "small"}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover opacity-0 data-[ready]:opacity-100"
        />
      )}
    </span>
  );
}

export function LibraryMedia({
  src,
  cover,
  mediaType,
  label,
  title,
  disabled,
  onInsert,
  children,
}: {
  src: string;
  cover?: string | null;
  mediaType: string;
  label: string;
  title?: string;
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
      title={title ?? label}
      aria-label={label}
      onDragStart={start}
      onDragEnd={() => drag.current?.abort()}
      onClick={() => onInsert()}
      className="group/media relative block aspect-square w-full overflow-hidden rounded-lg bg-muted/50 hover:ring-2 hover:ring-foreground/25 focus-visible:outline-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:z-20 focus-visible:after:rounded-[inherit] focus-visible:after:border-2 focus-visible:after:border-foreground disabled:opacity-60"
    >
      <LibraryThumbnail src={src} cover={cover} mediaType={mediaType} />
      <span className="pointer-events-none absolute inset-x-1 bottom-1 z-10 flex items-center gap-1 rounded-md bg-popover/95 px-1.5 py-1 text-[11px] text-foreground opacity-0 group-hover/media:opacity-100 group-focus-visible/media:opacity-100">
        <span className="min-w-0 flex-1 truncate text-left">{title || label}</span>
        <PlusIcon className="size-4 shrink-0" />
      </span>
      {children}
    </button>
  );
}
