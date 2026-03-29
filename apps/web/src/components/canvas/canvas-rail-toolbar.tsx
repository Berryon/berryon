import {
  selectActiveGenerationCount,
  selectGenerationTasks,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import {
  EraserIcon,
  FolderSimpleIcon,
  ImageIcon,
  ListChecksIcon,
  NoteIcon,
  PencilSimpleIcon,
  PlusIcon,
  TextTIcon,
  UploadSimpleIcon,
  VectorThreeIcon,
  VideoIcon,
} from "@phosphor-icons/react";
import type { ComponentType, ReactNode } from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { DefaultSizeStyle, type TLDefaultSizeStyle, useEditor } from "tldraw";
import { useShallow } from "zustand/react/shallow";
import { createDraftMediaCard, openCanvasUploadPicker } from "./canvas-media-card";
import { GenerationTaskPanel } from "./generation-task-panel";

type PanelKey = "add" | "assets" | "tasks" | "shapes" | null;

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
  const [activePanel, setActivePanel] = useState<PanelKey>("add");
  const [hoveredPanel, setHoveredPanel] = useState<PanelKey>(null);

  const navItems = useMemo(
    () =>
      [
        { key: "add", label: t("rail.addCard"), icon: PlusIcon },
        { key: "assets", label: t("rail.assets"), icon: FolderSimpleIcon },
        { key: "tasks", label: t("rail.tasks"), icon: ListChecksIcon },
        { key: "shapes", label: t("rail.shapes"), icon: PencilSimpleIcon },
      ] satisfies Array<{
        key: Exclude<PanelKey, null>;
        label: string;
        icon: ComponentType<{ className?: string }>;
      }>,
    [t],
  );

  const openPromptForMode = (mode: "image" | "video") => {
    createDraftMediaCard(editor, mode);
    setHoveredPanel(null);
  };

  const handleUploadClick = () => {
    setHoveredPanel(null);
    openCanvasUploadPicker(editor);
  };

  return (
    <>
      <div className="pointer-events-none fixed inset-y-0 left-2 z-[260] hidden items-center md:flex">
        <div
          className="pointer-events-auto flex items-center gap-4"
          onMouseLeave={() => setHoveredPanel(null)}
        >
          <div className="flex w-auto flex-col items-center rounded-full border border-border/80 bg-popover/75 backdrop-blur-md p-2">
            <div className="flex flex-col items-center gap-2">
              {navItems.map(({ key, label, icon: Icon }) => (
                <div
                  key={key}
                  className="relative"
                  onMouseEnter={() => {
                    setHoveredPanel(key);
                    setActivePanel(key);
                  }}
                >
                  <RailButton
                    label={label}
                    active={activePanel === key}
                    onClick={() => setActivePanel(key)}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </RailButton>
                  {key === "tasks" && activeGenerationCount > 0 && (
                    <span className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
                      {activeGenerationCount}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {hoveredPanel ? (
            <div className="w-[292px] rounded-[12px] border border-border/80 bg-popover/75 backdrop-blur-md p-3">
              {hoveredPanel === "add" ? (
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
                        setHoveredPanel(null);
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

              {hoveredPanel === "assets" ? (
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

              {hoveredPanel === "tasks" ? (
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

              {hoveredPanel === "shapes" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-foreground">
                    {t("rail.shapes")}
                  </div>
                  <div className="space-y-0.5">
                    <PanelItem
                      icon={TextTIcon}
                      title={t("rail.shapeTools.text")}
                      onClick={() => {
                        editor.setStyleForNextShapes(
                          DefaultSizeStyle,
                          getTextSizeForZoom(editor.getZoomLevel()),
                        );
                        editor.setCurrentTool("text");
                      }}
                    />
                    <PanelItem
                      icon={PencilSimpleIcon}
                      title={t("rail.shapeTools.draw")}
                      onClick={() => editor.setCurrentTool("draw")}
                    />
                    <PanelItem
                      icon={VectorThreeIcon}
                      title={t("rail.shapeTools.arrow")}
                      onClick={() => editor.setCurrentTool("arrow")}
                    />
                    <PanelItem
                      icon={EraserIcon}
                      title={t("rail.shapeTools.eraser")}
                      onClick={() => editor.setCurrentTool("eraser")}
                    />
                    <PanelItem
                      icon={NoteIcon}
                      title={t("rail.shapeTools.stickyNote")}
                      onClick={() => editor.setCurrentTool("sticky-note")}
                    />
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
