import {
  ArrowFatDownIcon,
  ArrowFatLeftIcon,
  ArrowFatRightIcon,
  ArrowFatUpIcon,
  CheckSquareIcon,
  CircleIcon,
  CloudIcon,
  DiamondIcon,
  EraserIcon,
  FrameCornersIcon,
  HeartIcon,
  HexagonIcon,
  ImagesIcon,
  LineSegmentIcon,
  ListChecksIcon,
  NoteIcon,
  OctagonIcon,
  ParallelogramIcon,
  PencilSimpleIcon,
  PentagonIcon,
  PlusIcon,
  ShapesIcon,
  SquareIcon,
  StackSimpleIcon,
  StarIcon,
  TextTIcon,
  TriangleIcon,
  VectorThreeIcon,
  XSquareIcon,
} from "@phosphor-icons/react";
import type { ComponentProps, ComponentType } from "react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DefaultSizeStyle,
  GeoShapeGeoStyle,
  type TLDefaultSizeStyle,
  type TLGeoShapeGeoStyle,
  useEditor,
  useValue,
} from "tldraw";
import { useShallow } from "zustand/react/shallow";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { activateCanvasTextTool } from "@/lib/canvas-layer-actions";
import { createSketchBoard } from "@/lib/sketch-board";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAssetStore } from "@/stores/use-asset-store";
import { type CanvasRailPanel, useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import {
  selectActiveGenerationCount,
  selectGenerationTasks,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { CanvasAddPanel } from "./canvas-add-panel";
import { createDraftMediaCard, openCanvasUploadPicker } from "./canvas-media-card";
import { GenerationTaskPanel } from "./generation-task-panel";
import { LayersPanel } from "./layers-panel/layers-panel";
import { PanelHeader, PanelPlaceholder } from "./rail-panel-chrome";

type PanelKey = CanvasRailPanel | null;

function getTextSizeForZoom(zoom: number): TLDefaultSizeStyle {
  if (zoom < 0.45) return "xl";
  if (zoom < 0.8) return "l";
  if (zoom >= 1.8) return "s";
  return "m";
}

function RailButton({
  label,
  active,
  children,
  ...props
}: ComponentProps<"button"> & {
  label: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className={cn(
        "flex h-14 w-13 flex-col items-center justify-center gap-1 rounded-xl transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/80 hover:text-foreground",
      )}
    >
      {children}
      <span className="text-[10px] font-medium leading-3">{label}</span>
    </button>
  );
}

function PanelToolButton({
  icon: Icon,
  title,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className="group relative flex h-12 items-center justify-center rounded-[10px] bg-muted/35 px-2 transition-colors hover:bg-accent/70 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
    >
      <Icon className="h-5 w-5 text-foreground" />
      <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-2 -translate-x-1/2 whitespace-nowrap rounded-[8px] border border-border/80 bg-popover/95 px-2 py-1 text-[11px] font-medium leading-none text-foreground opacity-0 shadow-[0_10px_24px_rgba(0,0,0,0.28)] transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
        {title}
      </span>
    </button>
  );
}

export function CanvasRailToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const generationTasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const activeGenerationCount = useGenerationTaskStore(selectActiveGenerationCount);
  const requestedPanel = useCanvasRailStore((state) => state.requestedPanel);
  const clearPanelRequest = useCanvasRailStore((state) => state.clearRequest);
  const [activePanel, setActivePanel] = useState<PanelKey>(null);
  const isAgentPanelOpen = useAgentStore((state) => state.isOpen);
  useEffect(() => {
    if (activePanel && window.matchMedia("(max-width: 767px)").matches)
      useAgentStore.getState().closePanel();
  }, [activePanel]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = useRef(true);
  const panelId = useId();
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const isPlacingText = useValue("placing text", () => editor.isIn("text.idle"), [editor]);

  const navItems = useMemo(
    () =>
      [
        { key: "add", label: t("rail.addCard"), icon: PlusIcon, groupEnd: false },
        { key: "shapes", label: t("rail.shapes"), icon: ShapesIcon, groupEnd: true },
        { key: "tasks", label: t("rail.tasks"), icon: ListChecksIcon, groupEnd: false },
        { key: "layers", label: t("rail.layers"), icon: StackSimpleIcon, groupEnd: false },
      ] satisfies Array<{
        key: Exclude<PanelKey, null>;
        label: string;
        icon: ComponentType<{ className?: string }>;
        groupEnd: boolean;
      }>,
    [t],
  );

  useEffect(() => {
    if (!requestedPanel) return;
    setActivePanel(requestedPanel);
    clearPanelRequest();
  }, [clearPanelRequest, requestedPanel]);

  const dismissPanel = useCallback(() => {
    restoreFocus.current = false;
    setActivePanel(null);
  }, []);

  const openAssets = () => {
    dismissPanel();
    useAssetStore.getState().openDialog();
  };

  const openPromptForMode = (mode: "image" | "video") => {
    createDraftMediaCard(editor, mode);
    dismissPanel();
  };

  const handleUploadClick = () => {
    dismissPanel();
    openCanvasUploadPicker(editor);
  };

  const selectTextTool = () => {
    editor.setStyleForNextShapes(DefaultSizeStyle, getTextSizeForZoom(editor.getZoomLevel()));
    activateCanvasTextTool(editor);
    dismissPanel();
  };

  const selectTool = (tool: Parameters<typeof editor.setCurrentTool>[0]) => {
    editor.setCurrentTool(tool);
    editor.getContainer().focus();
    dismissPanel();
  };

  const selectGeoTool = (geo: TLGeoShapeGeoStyle) => {
    editor.run(() => {
      editor.setStyleForNextShapes(GeoShapeGeoStyle, geo);
      editor.setCurrentTool("geo");
      editor.getContainer().focus();
    });
    dismissPanel();
  };

  const drawingTools = [
    { key: "text", icon: TextTIcon, title: t("rail.shapeTools.text"), onClick: selectTextTool },
    {
      key: "draw",
      icon: PencilSimpleIcon,
      title: t("rail.shapeTools.draw"),
      onClick: () => selectTool("draw"),
    },
    {
      key: "line",
      icon: LineSegmentIcon,
      title: t("rail.shapeTools.line"),
      onClick: () => selectTool("line"),
    },
    {
      key: "arrow",
      icon: VectorThreeIcon,
      title: t("rail.shapeTools.arrow"),
      onClick: () => selectTool("arrow"),
    },
    {
      key: "frame",
      icon: FrameCornersIcon,
      title: t("rail.shapeTools.frame"),
      onClick: () => selectTool("frame"),
    },
    {
      key: "stickyNote",
      icon: NoteIcon,
      title: t("rail.shapeTools.stickyNote"),
      onClick: () => selectTool("sticky-note"),
    },
    {
      key: "eraser",
      icon: EraserIcon,
      title: t("rail.shapeTools.eraser"),
      onClick: () => selectTool("eraser"),
    },
  ];

  const geoShapeTools: Array<{
    key: TLGeoShapeGeoStyle;
    icon: ComponentType<{ className?: string }>;
    title: string;
  }> = [
    { key: "rectangle", icon: SquareIcon, title: t("rail.shapeTools.rectangle") },
    { key: "ellipse", icon: CircleIcon, title: t("rail.shapeTools.ellipse") },
    { key: "triangle", icon: TriangleIcon, title: t("rail.shapeTools.triangle") },
    { key: "diamond", icon: DiamondIcon, title: t("rail.shapeTools.diamond") },
    { key: "star", icon: StarIcon, title: t("rail.shapeTools.star") },
    { key: "pentagon", icon: PentagonIcon, title: t("rail.shapeTools.pentagon") },
    { key: "hexagon", icon: HexagonIcon, title: t("rail.shapeTools.hexagon") },
    { key: "octagon", icon: OctagonIcon, title: t("rail.shapeTools.octagon") },
    { key: "rhombus", icon: DiamondIcon, title: t("rail.shapeTools.rhombus") },
    { key: "rhombus-2", icon: ParallelogramIcon, title: t("rail.shapeTools.rhombus2") },
    { key: "oval", icon: CircleIcon, title: t("rail.shapeTools.oval") },
    { key: "trapezoid", icon: ParallelogramIcon, title: t("rail.shapeTools.trapezoid") },
    { key: "arrow-left", icon: ArrowFatLeftIcon, title: t("rail.shapeTools.arrowLeft") },
    { key: "arrow-up", icon: ArrowFatUpIcon, title: t("rail.shapeTools.arrowUp") },
    { key: "arrow-down", icon: ArrowFatDownIcon, title: t("rail.shapeTools.arrowDown") },
    { key: "arrow-right", icon: ArrowFatRightIcon, title: t("rail.shapeTools.arrowRight") },
    { key: "cloud", icon: CloudIcon, title: t("rail.shapeTools.cloud") },
    { key: "x-box", icon: XSquareIcon, title: t("rail.shapeTools.xBox") },
    { key: "check-box", icon: CheckSquareIcon, title: t("rail.shapeTools.checkBox") },
    { key: "heart", icon: HeartIcon, title: t("rail.shapeTools.heart") },
  ];

  return (
    <>
      {isPlacingText && (
        <div
          role="status"
          className="pointer-events-none fixed top-24 left-1/2 z-260 -translate-x-1/2 whitespace-nowrap rounded-xl border border-border bg-popover px-4 py-2 text-sm text-foreground shadow-lg"
        >
          {t("rail.copy.textHint")}
        </div>
      )}
      <div
        className={cn(
          "pointer-events-none fixed bottom-16 left-2 z-260 flex items-center md:inset-y-0 md:bottom-0 md:left-[calc(var(--agent-dock-inset,0px)+0.5rem)]",
          isAgentPanelOpen && "max-md:hidden",
        )}
      >
        <Popover
          open={activePanel !== null && activePanel !== "layers"}
          onOpenChange={(open) => {
            if (!open) setActivePanel(null);
          }}
        >
          <PopoverAnchor asChild>
            <div ref={rootRef} className="pointer-events-auto relative flex items-center gap-4">
              <div className="flex items-center gap-1 rounded-2xl border border-border/80 bg-popover/95 p-1.5 shadow-lg md:flex-col">
                {navItems.map(({ key, label, icon: Icon, groupEnd }) => (
                  <div key={key} className="contents">
                    <div className="relative">
                      <RailButton
                        label={label}
                        active={activePanel === key}
                        aria-expanded={activePanel === key}
                        aria-controls={activePanel === key ? panelId : undefined}
                        aria-haspopup={key === "layers" ? undefined : "dialog"}
                        onClick={(event) => {
                          triggerRef.current = event.currentTarget;
                          restoreFocus.current = true;
                          setActivePanel((prev) => (prev === key ? null : key));
                        }}
                      >
                        <Icon className="h-5 w-5" />
                      </RailButton>
                      {key === "tasks" && activeGenerationCount > 0 && (
                        <span className="pointer-events-none absolute top-0 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
                          {activeGenerationCount}
                        </span>
                      )}
                    </div>
                    {groupEnd && (
                      <>
                        <span
                          aria-hidden="true"
                          className="mx-1 h-6 w-px bg-border/70 md:my-1 md:h-px md:w-6"
                        />
                        <RailButton label={t("rail.assets")} onClick={openAssets}>
                          <ImagesIcon className="h-5 w-5" />
                        </RailButton>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </PopoverAnchor>
          <PopoverContent
            id={panelId}
            aria-label={
              activePanel === "add"
                ? t("rail.copy.title")
                : navItems.find((item) => item.key === activePanel)?.label
            }
            side={isMobile ? "top" : "right"}
            align={isMobile ? "start" : "center"}
            sideOffset={12}
            collisionPadding={8}
            onInteractOutside={(event) => {
              if (event.target instanceof Node && rootRef.current?.contains(event.target)) {
                event.preventDefault();
              } else {
                restoreFocus.current = false;
              }
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (restoreFocus.current) triggerRef.current?.focus();
            }}
            className="z-270 max-h-[min(640px,var(--radix-popover-content-available-height))] w-[344px] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-2xl border-border/80 bg-popover p-3 shadow-xl"
          >
            {activePanel === "add" && (
              <CanvasAddPanel
                onClose={() => setActivePanel(null)}
                onImage={() => openPromptForMode("image")}
                onVideo={() => openPromptForMode("video")}
                onSketch={() => {
                  useAgentStore.getState().closePanel();
                  createSketchBoard(editor);
                  dismissPanel();
                }}
                onText={selectTextTool}
                onUpload={handleUploadClick}
                onAssets={openAssets}
              />
            )}
            {activePanel === "tasks" ? (
              <>
                <PanelHeader title={t("rail.tasks")} onClose={() => setActivePanel(null)} />
                {generationTasks.length === 0 ? (
                  <PanelPlaceholder
                    title={t("rail.placeholders.todo")}
                    description={t("rail.placeholders.tasks")}
                  />
                ) : (
                  <GenerationTaskPanel tasks={generationTasks} />
                )}
              </>
            ) : null}

            {activePanel === "shapes" ? (
              <>
                <PanelHeader title={t("rail.shapes")} onClose={() => setActivePanel(null)} />
                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 px-1 text-[11px] font-semibold text-muted-foreground">
                      {t("rail.shapeSections.tools")}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {drawingTools.map((tool) => (
                        <PanelToolButton
                          key={tool.key}
                          icon={tool.icon}
                          title={tool.title}
                          onClick={tool.onClick}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 px-1 text-[11px] font-semibold text-muted-foreground">
                      {t("rail.shapeSections.shapes")}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {geoShapeTools.map((tool) => (
                        <PanelToolButton
                          key={tool.key}
                          icon={tool.icon}
                          title={tool.title}
                          onClick={() => selectGeoTool(tool.key)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </PopoverContent>
        </Popover>
        {activePanel === "layers" && (
          <div
            id={panelId}
            className="pointer-events-auto absolute bottom-20 left-0 max-h-[calc(100dvh-180px)] w-[calc(100vw-16px)] max-w-[380px] overflow-y-auto overscroll-contain rounded-xl border border-border/80 bg-popover p-3 md:fixed md:top-24 md:bottom-auto md:left-[calc(var(--agent-dock-inset,0px)+86px)] md:w-[332px]"
          >
            <LayersPanel onClose={dismissPanel} />
          </div>
        )}
      </div>
    </>
  );
}
