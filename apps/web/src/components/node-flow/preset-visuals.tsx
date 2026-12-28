import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";

const FRAMES = [
  { id: "establishing", zoom: 1, focus: "50% 30%" },
  { id: "wide", zoom: 1.12, focus: "35% 45%" },
  { id: "medium", zoom: 1.3, focus: "50% 38%" },
  { id: "shoulder", zoom: 1.45, focus: "68% 30%" },
  { id: "close", zoom: 1.6, focus: "50% 24%" },
  { id: "detail", zoom: 1.9, focus: "50% 82%" },
  { id: "low", zoom: 1.2, focus: "45% 62%" },
  { id: "high", zoom: 1.15, focus: "55% 16%" },
  { id: "final", zoom: 1, focus: "50% 40%" },
];

export function StoryboardVisual({ image }: { image: string }) {
  return (
    <div
      aria-hidden
      data-preset-visual="storyboard"
      className="grid grid-cols-3 gap-0.5 overflow-hidden rounded-[10px] bg-border/80"
    >
      {FRAMES.map((frame) => (
        <span key={frame.id} className="relative aspect-video overflow-hidden bg-muted">
          <CdnImage
            src={image}
            alt=""
            draggable={false}
            className="h-full w-full object-cover opacity-45 grayscale"
            style={{ transform: `scale(${frame.zoom})`, objectPosition: frame.focus }}
          />
        </span>
      ))}
    </div>
  );
}

const FIGURES = {
  front: (
    <>
      <circle cx="24" cy="13" r="7" />
      <path d="M13 28c0-4 4-6 11-6s11 2 11 6l-2 17h-4l-1 25h-3l-1-22-1 22h-3l-1-25h-4z" />
    </>
  ),
  side: (
    <>
      <circle cx="24" cy="13" r="7" />
      <path d="M30 11l4 3-4 2z" />
      <path d="M19 27c0-3 2-5 5-5s6 2 6 6l-1 17-1 25h-6l-1-25z" />
    </>
  ),
  back: (
    <>
      <circle cx="24" cy="12" r="8" />
      <path d="M13 28c0-4 4-6 11-6s11 2 11 6l-2 17h-4l-1 25h-3l-1-22-1 22h-3l-1-25h-4z" />
      <path d="M24 25v18" stroke="hsl(var(--muted))" strokeWidth="1.5" />
    </>
  ),
};

export function CharacterVisual() {
  const { t } = useTranslation("nodeFlow");
  return (
    <div data-preset-visual="turnaround" className="grid grid-cols-3 gap-1.5">
      {(Object.keys(FIGURES) as (keyof typeof FIGURES)[]).map((view) => (
        <div
          key={view}
          className="grid justify-items-center gap-1.5 rounded-[10px] bg-muted/60 pt-3 pb-2"
        >
          <svg
            viewBox="0 0 48 74"
            className="h-20 fill-current text-muted-foreground/70"
            aria-hidden="true"
          >
            {FIGURES[view]}
          </svg>
          <span className="text-[11px] text-muted-foreground">{t(`aiEdit.views.${view}`)}</span>
        </div>
      ))}
    </div>
  );
}
