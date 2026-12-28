import type { ComponentType, SVGProps } from "react";
import { cn } from "@/lib/utils";

interface StarterCardProps {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  description: string;
  onClick: () => void;
  active?: boolean;
}

export function StarterCard({ icon: Icon, title, description, onClick, active }: StarterCardProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "group flex min-h-28 flex-col rounded-2xl border border-border/80 bg-popover/82 p-4 text-left shadow-xs backdrop-blur-md transition-[transform,border-color,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-foreground/20 hover:bg-popover hover:shadow-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        active && "border-foreground/25 bg-popover shadow-md",
      )}
      onClick={onClick}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-background/65 text-foreground transition-colors group-hover:bg-accent">
        <Icon aria-hidden={true} className="h-[18px] w-[18px]" />
      </span>
      <span className="mt-auto pt-5">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}
