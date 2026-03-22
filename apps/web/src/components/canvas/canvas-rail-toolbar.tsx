import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { selectGenerationTasks, useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  ArrowsClockwiseIcon,
  EraserIcon,
  FolderSimpleIcon,
  ImageIcon,
  PencilSimpleIcon,
  PlusIcon,
  TextAlignLeftIcon,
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

type PanelKey = "add" | "assets" | "tasks" | "shapes" | null;

function createShapeAtCenter(editor: ReturnType<typeof useEditor>, type: string, dx = 0, dy = 0) {
  const center = editor.screenToPage(editor.getViewportScreenCenter());
  editor.createShape({ type: type as never, x: center.x + dx, y: center.y + dy });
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
          ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05),0_6px_14px_rgba(0,0,0,0.18)]"
          : "text-white/68 hover:bg-white/8 hover:text-white",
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
      className="flex w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center text-white/72">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[14px] font-medium leading-5 text-white">{title}</div>
        {description ? (
          <div className="mt-0.5 text-[11px] leading-4 text-white/36">{description}</div>
        ) : null}
      </div>
    </button>
  );
}

function PanelPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-[10px] bg-white/[0.03] px-3 py-3">
      <div className="text-[14px] font-semibold text-white">{title}</div>
      <div className="mt-1 text-[11px] leading-4 text-white/42">{description}</div>
    </div>
  );
}

function TaskStatusBadge({
  status,
}: {
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
}) {
  const tones: Record<typeof status, string> = {
    queued: "bg-white/[0.06] text-white/72",
    running: "bg-[#0f3d2b] text-[#7ce6a6]",
    succeeded: "bg-[#112a40] text-[#7dc2ff]",
    failed: "bg-[#3b1616] text-[#ff9c9c]",
    cancelled: "bg-white/[0.06] text-white/48",
  };

  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tones[status]}`}>
      {status}
    </span>
  );
}

export function CanvasRailToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const generationTasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const [activePanel, setActivePanel] = useState<PanelKey>("add");
  const [hoveredPanel, setHoveredPanel] = useState<PanelKey>(null);

  const navItems = useMemo(
    () =>
      [
        { key: "add", label: t("rail.addCard"), icon: PlusIcon },
        { key: "assets", label: t("rail.assets"), icon: FolderSimpleIcon },
        { key: "tasks", label: t("rail.tasks"), icon: ArrowsClockwiseIcon },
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
          <div className="flex w-auto flex-col items-center rounded-full bg-[rgba(28,28,30,0.94)] p-2 shadow-[0_18px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
            <div className="flex flex-col items-center gap-2">
              {navItems.map(({ key, label, icon: Icon }) => (
                <div
                  key={key}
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
                </div>
              ))}
            </div>
          </div>

          {hoveredPanel ? (
            <div className="w-[292px] rounded-[12px] border border-white/8 bg-[rgba(28,28,30,0.96)] p-3 shadow-[0_18px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
              {hoveredPanel === "add" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-white/86">
                    {t("rail.copy.title")}
                  </div>
                  <div className="space-y-0.5">
                    <PanelItem
                      icon={TextAlignLeftIcon}
                      title={t("rail.copy.copy")}
                      onClick={() => createShapeAtCenter(editor, SCRIPT_SHAPE_TYPE, -220, -160)}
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
                    <div className="px-1 pt-2 text-[11px] font-semibold text-white/36">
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
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-white/86">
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
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-white/86">
                    {t("rail.tasks")}
                  </div>
                  {generationTasks.length === 0 ? (
                    <PanelPlaceholder
                      title={t("rail.placeholders.todo")}
                      description={t("rail.placeholders.tasks")}
                    />
                  ) : (
                    <div className="space-y-2">
                      {generationTasks.slice(0, 8).map((task) => (
                        <div key={task.id} className="rounded-[10px] bg-white/[0.03] px-3 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 text-[12px] font-medium text-white/88">
                              {task.type === "video_generate"
                                ? t("rail.taskKinds.video")
                                : t("rail.taskKinds.image")}
                            </div>
                            <TaskStatusBadge status={task.status} />
                          </div>
                          <div className="mt-1 line-clamp-2 text-[11px] leading-4 text-white/42">
                            {String(task.requestPayload.prompt ?? "")}
                          </div>
                          <div className="mt-2 flex items-center gap-3 text-[10px] text-white/38">
                            {task.queuePosition !== null ? (
                              <span>
                                {t("rail.taskQueuePosition", { count: task.queuePosition })}
                              </span>
                            ) : null}
                            <span>{task.providerModel}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : null}

              {hoveredPanel === "shapes" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-white/86">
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
