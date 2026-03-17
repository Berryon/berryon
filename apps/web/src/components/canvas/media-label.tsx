/**
 * MediaLabel — name label displayed above image/video shapes on canvas.
 * Rendered inside the shape's HTMLContainer, above the media content.
 */

import { Image, VideoCamera } from "@phosphor-icons/react";

interface MediaLabelProps {
  name: string;
  type: "image" | "video";
}

export function MediaLabel({ name, type }: MediaLabelProps) {
  if (!name) return null;

  const Icon = type === "video" ? VideoCamera : Image;

  return (
    <div className="flex items-center gap-1 px-0.5 pb-1 pt-0.5">
      <Icon className="h-3 w-3 shrink-0 text-muted-foreground" />
      <span className="truncate text-[11px] leading-tight text-muted-foreground">{name}</span>
    </div>
  );
}
