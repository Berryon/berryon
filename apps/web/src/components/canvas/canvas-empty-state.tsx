import { getCurrentPageShapeCount, shouldShowCanvasEmptyState } from "@/lib/canvas-empty-state";
import { getFeatureGuideUrl } from "@/lib/feature-guide";
import { useAgentStore } from "@/stores/use-agent-store";
import {
  ArrowSquareOutIcon,
  ImageSquareIcon,
  PaletteIcon,
  SparkleIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import type { ComponentType, SVGProps } from "react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "tldraw";
import { AgentIcon } from "./agent-icon";
import { createDraftMediaCard, openCanvasUploadPicker } from "./canvas-media-card";

interface CanvasEmptyStateProps {
  hydrated: boolean;
  suppressed: boolean;
}

interface StarterCardProps {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  description: string;
  onClick: () => void;
}

function StarterCard({ icon: Icon, title, description, onClick }: StarterCardProps) {
  return (
    <button
      type="button"
      className="group flex min-h-36 flex-col rounded-2xl border border-border/80 bg-popover/[0.82] p-4 text-left shadow-sm backdrop-blur-md transition-[transform,border-color,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-foreground/20 hover:bg-popover hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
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

export function CanvasEmptyState({ hydrated, suppressed }: CanvasEmptyStateProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const isAgentOpen = useAgentStore((state) => state.isOpen);
  const [shapeCount, setShapeCount] = useState(() => getCurrentPageShapeCount(editor));

  const syncShapeCount = useCallback(() => {
    setShapeCount(getCurrentPageShapeCount(editor));
  }, [editor]);

  useEffect(() => {
    syncShapeCount();
    return editor.store.listen(syncShapeCount, { scope: "document" });
  }, [editor, syncShapeCount]);

  useEffect(() => {
    if (hydrated) syncShapeCount();
  }, [hydrated, syncShapeCount]);

  if (isAgentOpen || !shouldShowCanvasEmptyState({ shapeCount, hydrated, suppressed })) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-start justify-center overflow-y-auto px-6 py-6 sm:py-24">
      <div
        className="pointer-events-auto my-auto w-full max-w-5xl overscroll-contain"
        onWheel={(event) => {
          if (Math.abs(event.deltaX) > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        style={{ overscrollBehavior: "contain" }}
      >
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            <SparkleIcon aria-hidden="true" className="h-4 w-4" />
            <span>{t("emptyState.eyebrow")}</span>
          </div>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
            {t("emptyState.title")}
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
            {t("emptyState.description")}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StarterCard
            icon={ImageSquareIcon}
            title={t("emptyState.actions.image.title")}
            description={t("emptyState.actions.image.description")}
            onClick={() => createDraftMediaCard(editor, "image")}
          />
          <StarterCard
            icon={VideoCameraIcon}
            title={t("emptyState.actions.video.title")}
            description={t("emptyState.actions.video.description")}
            onClick={() => createDraftMediaCard(editor, "video")}
          />
          <StarterCard
            icon={AgentIcon}
            title={t("emptyState.actions.agent.title")}
            description={t("emptyState.actions.agent.description")}
            onClick={() => useAgentStore.getState().openPanel()}
          />
          <StarterCard
            icon={UploadSimpleIcon}
            title={t("emptyState.actions.upload.title")}
            description={t("emptyState.actions.upload.description")}
            onClick={() => openCanvasUploadPicker(editor)}
          />
        </div>

        <a
          href={getFeatureGuideUrl("empty_canvas")}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex items-center gap-3 rounded-2xl border border-border/70 bg-popover/[0.68] px-4 py-3 text-left backdrop-blur-md transition-colors hover:border-foreground/20 hover:bg-popover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-background/65 text-foreground">
            <PaletteIcon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground">
              {t("emptyState.brandKitGuide.title")}
            </span>
            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
              {t("emptyState.brandKitGuide.description")}
            </span>
          </span>
          <span className="hidden shrink-0 items-center gap-1 text-xs font-medium text-foreground sm:flex">
            {t("emptyState.brandKitGuide.action")}
            <ArrowSquareOutIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </a>
      </div>
    </div>
  );
}
