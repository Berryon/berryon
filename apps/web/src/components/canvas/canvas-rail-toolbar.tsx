import {
  selectActiveGenerationCount,
  selectGenerationTasks,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CheckSquareIcon,
  CircleIcon,
  CloudIcon,
  DiamondIcon,
  EraserIcon,
  FolderSimpleIcon,
  FrameCornersIcon,
  HeartIcon,
  HexagonIcon,
  ImageIcon,
  LineSegmentIcon,
  ListChecksIcon,
  NoteIcon,
  OctagonIcon,
  ParallelogramIcon,
  PencilSimpleIcon,
  PentagonIcon,
  PlusIcon,
  SquareIcon,
  StackSimpleIcon,
  StarIcon,
  TextTIcon,
  TriangleIcon,
  UploadSimpleIcon,
  VectorThreeIcon,
  VideoIcon,
  XSquareIcon,
} from "@phosphor-icons/react";
import type { ComponentType, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DefaultSizeStyle,
  GeoShapeGeoStyle,
  type TLDefaultSizeStyle,
  type TLGeoShapeGeoStyle,
  useEditor,
} from "tldraw";
import { useShallow } from "zustand/react/shallow";
import { createDraftMediaCard, openCanvasUploadPicker } from "./canvas-media-card";
import { GenerationTaskPanel } from "./generation-task-panel";
import { LayersPanel } from "./layers-panel/layers-panel";

type PanelKey = "add" | "assets" | "tasks" | "shapes" | "layers" | null;

/**
 * Hover-type panels open when the pointer enters the rail button and close
 * when it leaves the rail + card area. Menu items inside them dismiss the
 * panel after selection. These are "quick tool" panels where the user
 * picks one thing and leaves.
 *
 * Everything else (assets, tasks, layers) is click-type: it opens on click,
 * stays open until the user clicks the same button again, clicks outside the
 * rail + card, or presses Escape. These are "persistent workspace" panels
 * where the user needs to interact with content inside the panel.
 */
const HOVER_PANELS: ReadonlySet<Exclude<PanelKey, null>> = new Set(["add", "shapes"]);

function isHoverPanel(key: Exclude<PanelKey, null>): boolean {
  return HOVER_PANELS.has(key);
}

function getTextSizeForZoom(zoom: number): TLDefaultSizeStyle {
  if (zoom < 0.45) return "xl";
  if (zoom < 0.8) return "l";
  if (zoom >= 1.8) return "s";
  return "m";
}

function RailButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={[
        "flex h-10 w-10 items-center justify-center rounded-full transition-all",
        active
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/80 hover:text-foreground",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function PanelItem({
  icon: Icon,
  title,
  description,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left transition-colors hover:bg-accent/65"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[14px] font-medium leading-5 text-foreground">{title}</div>
        {description ? (
          <div className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{description}</div>
        ) : null}
      </div>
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
      className="group relative flex h-12 items-center justify-center rounded-[10px] bg-muted/35 px-2 transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <Icon className="h-5 w-5 text-foreground" />
      <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-2 -translate-x-1/2 whitespace-nowrap rounded-[8px] border border-border/80 bg-popover/95 px-2 py-1 text-[11px] font-medium leading-none text-foreground opacity-0 shadow-[0_10px_24px_rgba(0,0,0,0.28)] transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
        {title}
      </span>
    </button>
  );
}

function PanelPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-[10px] bg-muted/40 px-3 py-3">
      <div className="text-[14px] font-semibold text-foreground">{title}</div>
      <div className="mt-1 text-[11px] leading-4 text-muted-foreground">{description}</div>
    </div>
  );
}

export function CanvasRailToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const generationTasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const activeGenerationCount = useGenerationTaskStore(selectActiveGenerationCount);
  // Single source of truth: which panel is currently visible. Null means no
  // panel is open. Hover-type panels write here on enter and clear on leave;
  // click-type panels toggle here on click and clear on click-outside / Esc.
  const [activePanel, setActivePanel] = useState<PanelKey>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const navItems = useMemo(
    () =>
      [
        { key: "add", label: t("rail.addCard"), icon: PlusIcon, groupEnd: false },
        { key: "shapes", label: t("rail.shapes"), icon: PencilSimpleIcon, groupEnd: true },
        { key: "assets", label: t("rail.assets"), icon: FolderSimpleIcon, groupEnd: false },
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

  // Click-outside + Escape close click-type panels only. Hover panels close
  // via `onMouseLeave` on the rail root, so this listener leaves them alone.
  useEffect(() => {
    if (!activePanel || isHoverPanel(activePanel)) return;

    const handlePointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (root && event.target instanceof Node && root.contains(event.target)) return;
      setActivePanel(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActivePanel(null);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activePanel]);

  const dismissPanel = useCallback(() => {
    setActivePanel(null);
  }, []);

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
    editor.setCurrentTool("text");
    dismissPanel();
  };

  const selectTool = (tool: Parameters<typeof editor.setCurrentTool>[0]) => {
    editor.setCurrentTool(tool);
    dismissPanel();
  };

  const selectGeoTool = (geo: TLGeoShapeGeoStyle) => {
    editor.run(() => {
      editor.setStyleForNextShapes(GeoShapeGeoStyle, geo);
      editor.setCurrentTool("geo");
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
    { key: "arrow-left", icon: ArrowLeftIcon, title: t("rail.shapeTools.arrowLeft") },
    { key: "arrow-up", icon: ArrowUpIcon, title: t("rail.shapeTools.arrowUp") },
    { key: "arrow-down", icon: ArrowDownIcon, title: t("rail.shapeTools.arrowDown") },
    { key: "arrow-right", icon: ArrowRightIcon, title: t("rail.shapeTools.arrowRight") },
    { key: "cloud", icon: CloudIcon, title: t("rail.shapeTools.cloud") },
    { key: "x-box", icon: XSquareIcon, title: t("rail.shapeTools.xBox") },
    { key: "check-box", icon: CheckSquareIcon, title: t("rail.shapeTools.checkBox") },
    { key: "heart", icon: HeartIcon, title: t("rail.shapeTools.heart") },
  ];

  return (
    <>
      <div className="pointer-events-none fixed inset-y-0 left-2 z-[260] hidden items-center md:flex">
        <div
          ref={rootRef}
          className="pointer-events-auto flex items-center gap-4"
          // Hover-type panels auto-dismiss when the pointer leaves the rail +
          // card area entirely. Click-type panels ignore this — they're
          // dismissed via the click-outside listener instead.
          onMouseLeave={() => {
            setActivePanel((prev) => (prev && isHoverPanel(prev) ? null : prev));
          }}
        >
          <div className="flex w-auto flex-col items-center rounded-full border border-border/80 bg-popover/75 backdrop-blur-md p-2">
            <div className="flex flex-col items-center gap-2">
              {navItems.map(({ key, label, icon: Icon, groupEnd }, index) => {
                const hoverPanel = isHoverPanel(key);
                return (
                  <div key={key} className="contents">
                    <div
                      className="relative"
                      onMouseEnter={hoverPanel ? () => setActivePanel(key) : undefined}
                    >
                      <RailButton
                        label={label}
                        active={activePanel === key}
                        onClick={() => {
                          if (hoverPanel) {
                            setActivePanel(key);
                          } else {
                            setActivePanel((prev) => (prev === key ? null : key));
                          }
                        }}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                      </RailButton>
                      {key === "tasks" && activeGenerationCount > 0 && (
                        <span className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
                          {activeGenerationCount}
                        </span>
                      )}
                    </div>
                    {groupEnd && index < navItems.length - 1 ? (
                      <span aria-hidden="true" className="my-1 h-px w-5 bg-border/70" />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {activePanel ? (
            <div className="w-[332px] rounded-[12px] border border-border/80 bg-popover/75 backdrop-blur-md p-3">
              {activePanel === "add" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-foreground">
                    {t("rail.copy.title")}
                  </div>
                  <div className="space-y-0.5">
                    <PanelItem
                      icon={TextTIcon}
                      title={t("rail.copy.text")}
                      onClick={() => {
                        editor.setStyleForNextShapes(
                          DefaultSizeStyle,
                          getTextSizeForZoom(editor.getZoomLevel()),
                        );
                        editor.setCurrentTool("text");
                        dismissPanel();
                      }}
                    />
                    <PanelItem
                      icon={ImageIcon}
                      title={t("rail.copy.image")}
                      onClick={() => openPromptForMode("image")}
                    />
                    <PanelItem
                      icon={VideoIcon}
                      title={t("rail.copy.video")}
                      onClick={() => openPromptForMode("video")}
                    />
                    <div className="px-1 pt-2 text-[11px] font-semibold text-muted-foreground">
                      {t("rail.copy.addResources")}
                    </div>
                    <PanelItem
                      icon={UploadSimpleIcon}
                      title={t("rail.copy.upload")}
                      onClick={handleUploadClick}
                    />
                  </div>
                </>
              ) : null}

              {activePanel === "assets" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-foreground">
                    {t("rail.assets")}
                  </div>
                  <PanelPlaceholder
                    title={t("rail.placeholders.todo")}
                    description={t("rail.placeholders.assets")}
                  />
                </>
              ) : null}

              {activePanel === "tasks" ? (
                <>
                  <div className="mb-2 px-1 text-[13px] font-semibold text-foreground">
                    {t("rail.tasks")}
                  </div>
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
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-foreground">
                    {t("rail.shapes")}
                  </div>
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

              {activePanel === "layers" ? <LayersPanel /> : null}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
