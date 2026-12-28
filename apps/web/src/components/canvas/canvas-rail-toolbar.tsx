import {
  BoundingBoxIcon,
  CaretDownIcon,
  ChatCircleIcon,
  CircleIcon,
  CursorIcon,
  EraserIcon,
  FrameCornersIcon,
  HandIcon,
  ImageIcon,
  LassoIcon,
  LineSegmentIcon,
  PencilSimpleIcon,
  type Icon as PhosphorIcon,
  PushPinIcon,
  ShapesIcon,
  SquareIcon,
  StarIcon,
  TextTIcon,
  TriangleIcon,
  VectorThreeIcon,
} from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DefaultColorStyle,
  DefaultSizeStyle,
  type Editor,
  GeoShapeGeoStyle,
  getDefaultColorTheme,
  type TLDefaultColorStyle,
  type TLDefaultSizeStyle,
  type TLGeoShapeGeoStyle,
  useEditor,
  useValue,
} from "tldraw";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { env } from "@/env";
import { activateCanvasTextTool } from "@/lib/canvas-layer-actions";
import { createSketchBoard } from "@/lib/sketch-board";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { type CommentMarkMode, useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { CanvasAddPanel } from "./canvas-add-panel";
import { toggleCanvasCommentTool } from "./canvas-comment-tool";
import { createDraftMediaCard, openCanvasUploadPicker } from "./canvas-media-card";

type MenuKey = "pointer" | "sketch" | "add" | null;
type SketchToolKey =
  | "frame"
  | "draw"
  | "text"
  | "rectangle"
  | "line"
  | "arrow"
  | "ellipse"
  | "triangle"
  | "star";

const SKETCH_TOOL_IDS = new Set(["frame", "draw", "text", "geo", "line", "arrow", "eraser"]);
const STROKE_COLORS: TLDefaultColorStyle[] = [
  "black",
  "white",
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "violet",
];
const STROKE_SIZES: Array<{ size: TLDefaultSizeStyle; key: string; dot: number }> = [
  { size: "s", key: "widthS", dot: 4 },
  { size: "m", key: "widthM", dot: 6 },
  { size: "l", key: "widthL", dot: 9 },
  { size: "xl", key: "widthXl", dot: 12 },
];

function getTextSizeForZoom(zoom: number): TLDefaultSizeStyle {
  if (zoom < 0.45) return "xl";
  if (zoom < 0.8) return "l";
  if (zoom >= 1.8) return "s";
  return "m";
}

function BarButton({
  label,
  active,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cn(
        "flex h-9 items-center justify-center rounded-full text-muted-foreground transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-accent text-foreground" : "hover:bg-accent/70 hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

function SplitSegment({
  main,
  chevronLabel,
  open,
  onOpenChange,
  active,
  menu,
  menuClassName,
}: {
  main: ReactNode;
  chevronLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  active?: boolean;
  menu: ReactNode;
  menuClassName?: string;
}) {
  return (
    <div className={cn("flex items-center rounded-full", active && "bg-accent")}>
      {main}
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={chevronLabel}
            title={chevronLabel}
            className={cn(
              "-ml-1 flex h-9 w-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              open && "text-foreground",
            )}
          >
            <CaretDownIcon className="h-3 w-3" weight="bold" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="center"
          sideOffset={12}
          collisionPadding={8}
          style={{ zIndex: 270 }}
          className={cn(
            "rounded-[14px] border-border/80 bg-popover/95 p-1.5 shadow-xl backdrop-blur-xl",
            menuClassName,
          )}
        >
          {menu}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function MenuRow({
  icon: Icon,
  label,
  shortcut,
  active,
  onClick,
}: {
  icon: PhosphorIcon;
  label: string;
  shortcut?: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "flex h-8 w-full items-center gap-2.5 rounded-[8px] px-2 text-left text-[13px] transition-colors focus-visible:bg-accent/70 focus-visible:outline-hidden",
        active ? "bg-accent text-foreground" : "text-foreground/90 hover:bg-accent/70",
      )}
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut ? (
        <kbd className="shrink-0 font-sans text-[11px] text-muted-foreground">{shortcut}</kbd>
      ) : null}
    </button>
  );
}

function useActiveSketchTool(editor: Editor): SketchToolKey | "eraser" | null {
  return useValue("active sketch tool", () => {
    const tool = editor.getCurrentToolId();
    if (tool === "geo") {
      const geo = editor.getStyleForNextShape(GeoShapeGeoStyle);
      if (geo === "ellipse" || geo === "triangle" || geo === "star") return geo;
      return "rectangle";
    }
    if (SKETCH_TOOL_IDS.has(tool)) return tool as SketchToolKey | "eraser";
    return null;
  }, [editor]);
}

function StrokeSettingsPill({ editor }: { editor: Editor }) {
  const { t } = useTranslation("canvas");
  const color = useValue("stroke color", () => editor.getStyleForNextShape(DefaultColorStyle), [
    editor,
  ]);
  const size = useValue("stroke size", () => editor.getStyleForNextShape(DefaultSizeStyle), [
    editor,
  ]);
  const isEraser = useValue("eraser active", () => editor.getCurrentToolId() === "eraser", [
    editor,
  ]);
  const isDarkMode = useValue("dark mode", () => editor.user.getIsDarkMode(), [editor]);
  const theme = getDefaultColorTheme({ isDarkMode });

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring form semantics to a toolbar pill
    <div
      role="group"
      aria-label={t("workspaceDrawers.stroke.label")}
      className="pointer-events-auto flex h-10 items-center gap-1 rounded-full border border-border/80 bg-popover/90 px-2 shadow-lg backdrop-blur-xl"
    >
      <div role="radiogroup" aria-label={t("workspaceDrawers.stroke.color")} className="flex">
        {STROKE_COLORS.map((swatch) => (
          // biome-ignore lint/a11y/useSemanticElements: compact swatch radio buttons
          <button
            key={swatch}
            type="button"
            role="radio"
            aria-checked={color === swatch}
            aria-label={swatch}
            title={swatch}
            onClick={() => {
              editor.setStyleForNextShapes(DefaultColorStyle, swatch);
              if (isEraser) editor.setCurrentTool("draw");
            }}
            className="flex h-7 w-6 items-center justify-center rounded-full focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn(
                "h-4 w-4 rounded-full border border-border/60",
                color === swatch && "ring-2 ring-foreground/70 ring-offset-1 ring-offset-popover",
              )}
              style={{ backgroundColor: theme[swatch].solid }}
            />
          </button>
        ))}
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border/70" />
      <div role="radiogroup" aria-label={t("workspaceDrawers.stroke.width")} className="flex">
        {STROKE_SIZES.map((option) => (
          // biome-ignore lint/a11y/useSemanticElements: compact stroke width radio buttons
          <button
            key={option.size}
            type="button"
            role="radio"
            aria-checked={size === option.size}
            aria-label={t(`workspaceDrawers.stroke.${option.key}`)}
            title={t(`workspaceDrawers.stroke.${option.key}`)}
            onClick={() => {
              editor.setStyleForNextShapes(DefaultSizeStyle, option.size);
              if (isEraser) editor.setCurrentTool("draw");
            }}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-full transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              size === option.size ? "bg-accent" : "hover:bg-accent/70",
            )}
          >
            <span
              className="rounded-full bg-foreground"
              style={{ width: option.dot, height: option.dot }}
            />
          </button>
        ))}
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border/70" />
      <BarButton
        label={t("workspaceDrawers.stroke.pencil")}
        active={!isEraser}
        aria-pressed={!isEraser}
        className="w-8"
        onClick={() => editor.setCurrentTool("draw")}
      >
        <PencilSimpleIcon className="h-4 w-4" />
      </BarButton>
      <BarButton
        label={t("workspaceDrawers.stroke.eraser")}
        active={isEraser}
        aria-pressed={isEraser}
        className="w-8"
        onClick={() => editor.setCurrentTool(isEraser ? "draw" : "eraser")}
      >
        <EraserIcon className="h-4 w-4" />
      </BarButton>
    </div>
  );
}

function CommentModePill({ onAllComments }: { onAllComments: () => void }) {
  const { t } = useTranslation("canvas");
  const mode = useCanvasRailStore((state) => state.commentMarkMode);
  const setMode = useCanvasRailStore((state) => state.setCommentMarkMode);
  const modes: Array<{ key: CommentMarkMode; icon: PhosphorIcon }> = [
    { key: "pin", icon: PushPinIcon },
    { key: "lasso", icon: LassoIcon },
    { key: "box", icon: BoundingBoxIcon },
  ];
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring form semantics to a toolbar pill
    <div
      role="group"
      aria-label={t("workspaceDrawers.commentModes.label")}
      className="pointer-events-auto flex h-9 items-center gap-0.5 rounded-full border border-border/80 bg-popover/90 px-1 shadow-lg backdrop-blur-xl"
    >
      {modes.map(({ key, icon: Icon }) => (
        <BarButton
          key={key}
          label={t(`workspaceDrawers.commentModes.${key}`)}
          active={mode === key}
          aria-pressed={mode === key}
          className="h-7 gap-1.5 px-2.5 text-[12px]"
          onClick={() => setMode(key)}
        >
          <Icon className="h-3.5 w-3.5" />
          <span>{t(`workspaceDrawers.commentModes.${key}`)}</span>
        </BarButton>
      ))}
      <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border/70" />
      <BarButton
        label={t("workspaceDrawers.commentModes.allComments")}
        className="h-7 px-2.5 text-[12px]"
        onClick={onAllComments}
      >
        {t("workspaceDrawers.commentModes.allComments")}
      </BarButton>
    </div>
  );
}

/**
 * Bottom-center creation bar: pointer modes, comment marking, sketch primitives and media
 * generation. It centers on the canvas area left between the docked side panels.
 */
const RAIL_CENTER =
  "calc((100% + var(--agent-dock-inset, 0px) + var(--left-resource-inset, 0px) - var(--right-drawer-inset, 0px) - var(--agent-right-dock-inset, 0px)) / 2)";
const RAIL_HALF_WIDTH = "160px";
const RAIL_CLEAR_OF_ZOOM = `clamp(var(--agent-dock-inset, 0px) + var(--left-resource-inset, 0px) + ${RAIL_HALF_WIDTH}, ${RAIL_CENTER}, 100% - var(--right-drawer-inset, 0px) - var(--agent-right-dock-inset, 0px) - var(--rail-zoom) - ${RAIL_HALF_WIDTH})`;

export function CanvasRailToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const requestedPanel = useCanvasRailStore((state) => state.requestedPanel);
  const clearPanelRequest = useCanvasRailStore((state) => state.clearRequest);
  const commentToolActive = useCanvasRailStore((state) => state.commentToolActive);
  const setCommentToolActive = useCanvasRailStore((state) => state.setCommentToolActive);
  const setRightDrawer = useCanvasRailStore((state) => state.setRightDrawer);
  const setLeftDrawer = useCanvasRailStore((state) => state.setLeftDrawer);
  const isAgentPanelOpen = useAgentStore((state) => state.isOpen);
  const editMode = useAIStore((state) => state.editMode);
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const currentTool = useValue("current tool", () => editor.getCurrentToolId(), [editor]);
  const isPlacingText = useValue("placing text", () => editor.isIn("text.idle"), [editor]);
  const activeSketchTool = useActiveSketchTool(editor);
  const isHandMode = currentTool === "hand";
  const showStrokePill = !commentToolActive && (currentTool === "draw" || currentTool === "eraser");

  useEffect(() => {
    if (!requestedPanel) return;
    if (requestedPanel === "add") setOpenMenu("add");
    if (requestedPanel === "shapes") setOpenMenu("sketch");
    clearPanelRequest();
  }, [clearPanelRequest, requestedPanel]);

  // Any canvas tool other than select ends comment marking, so the two never fight over clicks.
  useEffect(() => {
    if (commentToolActive && currentTool !== "select") setCommentToolActive(false);
  }, [commentToolActive, currentTool, setCommentToolActive]);

  const closeMenu = () => setOpenMenu(null);

  const focusCanvas = () => editor.getContainer().focus();

  const selectPointerTool = (tool: "select" | "hand") => {
    setCommentToolActive(false);
    editor.setCurrentTool(tool);
    focusCanvas();
    closeMenu();
  };

  const toggleComment = () => {
    toggleCanvasCommentTool(editor);
    closeMenu();
  };

  const selectTextTool = () => {
    setCommentToolActive(false);
    editor.setStyleForNextShapes(DefaultSizeStyle, getTextSizeForZoom(editor.getZoomLevel()));
    activateCanvasTextTool(editor);
    closeMenu();
  };

  const selectTool = (tool: "frame" | "draw" | "line" | "arrow") => {
    setCommentToolActive(false);
    editor.setCurrentTool(tool);
    focusCanvas();
    closeMenu();
  };

  const selectGeoTool = (geo: TLGeoShapeGeoStyle) => {
    setCommentToolActive(false);
    editor.run(() => {
      editor.setStyleForNextShapes(GeoShapeGeoStyle, geo);
      editor.setCurrentTool("geo");
    });
    focusCanvas();
    closeMenu();
  };

  const createMediaCard = (mode: "image" | "video") => {
    setCommentToolActive(false);
    createDraftMediaCard(editor, mode);
    closeMenu();
  };

  const sketchTools: Array<
    | {
        key: SketchToolKey;
        icon: PhosphorIcon;
        label: string;
        shortcut?: string;
        onClick: () => void;
      }
    | "divider"
  > = [
    {
      key: "frame",
      icon: FrameCornersIcon,
      label: t("workspaceDrawers.sketch.frame"),
      shortcut: "F",
      onClick: () => selectTool("frame"),
    },
    {
      key: "draw",
      icon: PencilSimpleIcon,
      label: t("workspaceDrawers.sketch.pencil"),
      shortcut: "P",
      onClick: () => selectTool("draw"),
    },
    {
      key: "text",
      icon: TextTIcon,
      label: t("workspaceDrawers.sketch.text"),
      shortcut: "T",
      onClick: selectTextTool,
    },
    "divider",
    {
      key: "rectangle",
      icon: SquareIcon,
      label: t("workspaceDrawers.sketch.rectangle"),
      shortcut: "R",
      onClick: () => selectGeoTool("rectangle"),
    },
    {
      key: "line",
      icon: LineSegmentIcon,
      label: t("workspaceDrawers.sketch.line"),
      shortcut: "L",
      onClick: () => selectTool("line"),
    },
    {
      key: "arrow",
      icon: VectorThreeIcon,
      label: t("workspaceDrawers.sketch.arrow"),
      shortcut: "⇧L",
      onClick: () => selectTool("arrow"),
    },
    {
      key: "ellipse",
      icon: CircleIcon,
      label: t("workspaceDrawers.sketch.ellipse"),
      shortcut: "O",
      onClick: () => selectGeoTool("ellipse"),
    },
    {
      key: "triangle",
      icon: TriangleIcon,
      label: t("workspaceDrawers.sketch.polygon"),
      onClick: () => selectGeoTool("triangle"),
    },
    {
      key: "star",
      icon: StarIcon,
      label: t("workspaceDrawers.sketch.star"),
      onClick: () => selectGeoTool("star"),
    },
  ];
  const activeSketchEntry = sketchTools.find(
    (tool) => tool !== "divider" && tool.key === activeSketchTool,
  );
  const SketchIcon =
    activeSketchTool === "eraser"
      ? EraserIcon
      : activeSketchEntry && activeSketchEntry !== "divider"
        ? activeSketchEntry.icon
        : ShapesIcon;
  const pointerActive = !commentToolActive && (currentTool === "select" || isHandMode);

  if (editMode !== "normal") return null;

  return (
    <>
      {isPlacingText && (
        <div
          role="status"
          className="pointer-events-none absolute top-24 left-1/2 z-260 -translate-x-1/2 whitespace-nowrap rounded-xl border border-border bg-popover px-4 py-2 text-sm text-foreground shadow-lg"
        >
          {t("workspaceDrawers.toolbar.textHint")}
        </div>
      )}
      <nav
        aria-label={t("workspaceDrawers.toolbar.label")}
        className={cn(
          "pointer-events-none absolute bottom-3 z-200 flex -translate-x-1/2 flex-col items-center gap-2 transition-[left] duration-200 ease-out [--rail-zoom:272px] max-sm:bottom-16 max-sm:[--rail-zoom:0px]",
          isAgentPanelOpen && "max-md:hidden",
        )}
        style={{
          left: env.VITE_SELF_HOST_MODE ? RAIL_CLEAR_OF_ZOOM : RAIL_CENTER,
        }}
      >
        {commentToolActive ? (
          <CommentModePill
            onAllComments={() => {
              setRightDrawer("comments");
            }}
          />
        ) : null}
        {showStrokePill ? <StrokeSettingsPill editor={editor} /> : null}
        <div className="pointer-events-auto flex h-11 items-center gap-1 rounded-full border border-border/80 bg-popover/90 px-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.32)] backdrop-blur-xl">
          <SplitSegment
            active={pointerActive}
            open={openMenu === "pointer"}
            onOpenChange={(open) => setOpenMenu(open ? "pointer" : null)}
            chevronLabel={t("workspaceDrawers.toolbar.pointerModes")}
            menuClassName="w-[200px]"
            main={
              <BarButton
                label={t(
                  isHandMode
                    ? "workspaceDrawers.toolbar.handShortcut"
                    : "workspaceDrawers.toolbar.selectShortcut",
                )}
                aria-pressed={pointerActive}
                className="w-9"
                onClick={() => selectPointerTool("select")}
              >
                {isHandMode ? (
                  <HandIcon className="h-[18px] w-[18px]" />
                ) : (
                  <CursorIcon className="h-[18px] w-[18px]" />
                )}
              </BarButton>
            }
            menu={
              <div role="menu" aria-label={t("workspaceDrawers.toolbar.pointerModes")}>
                <MenuRow
                  icon={CursorIcon}
                  label={t("workspaceDrawers.toolbar.select")}
                  shortcut="V"
                  active={currentTool === "select"}
                  onClick={() => selectPointerTool("select")}
                />
                <MenuRow
                  icon={HandIcon}
                  label={t("workspaceDrawers.toolbar.hand")}
                  shortcut="H"
                  active={isHandMode}
                  onClick={() => selectPointerTool("hand")}
                />
              </div>
            }
          />
          <BarButton
            label={t("workspaceDrawers.toolbar.comment")}
            active={commentToolActive}
            aria-pressed={commentToolActive}
            className="w-9"
            onClick={toggleComment}
          >
            <ChatCircleIcon className="h-[18px] w-[18px]" />
          </BarButton>
          <Popover
            open={openMenu === "sketch"}
            onOpenChange={(open) => setOpenMenu(open ? "sketch" : null)}
          >
            <PopoverTrigger asChild>
              <BarButton
                label={t("workspaceDrawers.toolbar.sketch")}
                active={!commentToolActive && activeSketchTool !== null}
                aria-haspopup="menu"
                className="w-9"
              >
                <SketchIcon className="h-[18px] w-[18px]" />
              </BarButton>
            </PopoverTrigger>
            <PopoverContent
              side="top"
              align="center"
              sideOffset={12}
              collisionPadding={8}
              style={{ zIndex: 270 }}
              className="w-[208px] rounded-[14px] border-border/80 bg-popover/95 p-1.5 shadow-xl backdrop-blur-xl"
            >
              <div role="menu" aria-label={t("workspaceDrawers.sketch.label")}>
                {sketchTools.map((tool, index) =>
                  tool === "divider" ? (
                    <hr
                      // biome-ignore lint/suspicious/noArrayIndexKey: one static divider
                      key={`divider-${index}`}
                      className="mx-1 my-1 h-px border-0 bg-border/70"
                    />
                  ) : (
                    <MenuRow
                      key={tool.key}
                      icon={tool.icon}
                      label={tool.label}
                      shortcut={tool.shortcut}
                      active={activeSketchTool === tool.key}
                      onClick={tool.onClick}
                    />
                  ),
                )}
              </div>
            </PopoverContent>
          </Popover>
          <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-border/70" />
          <SplitSegment
            open={openMenu === "add"}
            onOpenChange={(open) => setOpenMenu(open ? "add" : null)}
            chevronLabel={t("workspaceDrawers.toolbar.moreCreate")}
            menuClassName="w-[284px]"
            main={
              <BarButton
                label={`${t("workspaceDrawers.toolbar.imageGen")} (A)`}
                className="gap-1.5 pr-2.5 pl-3 text-[13px] font-medium text-foreground"
                onClick={() => createMediaCard("image")}
              >
                <ImageIcon className="h-[18px] w-[18px]" />
                <span className="max-sm:hidden">{t("workspaceDrawers.toolbar.imageGen")}</span>
              </BarButton>
            }
            menu={
              <CanvasAddPanel
                onClose={closeMenu}
                onImage={() => createMediaCard("image")}
                onVideo={() => createMediaCard("video")}
                onSketch={() => {
                  setCommentToolActive(false);
                  useAgentStore.getState().closePanel();
                  createSketchBoard(editor);
                }}
                onText={selectTextTool}
                onUpload={() => openCanvasUploadPicker(editor)}
                onAssets={() => setLeftDrawer("assets")}
              />
            }
          />
        </div>
      </nav>
    </>
  );
}
