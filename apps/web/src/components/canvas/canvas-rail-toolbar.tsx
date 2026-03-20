import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
} from "@/lib/image-assets";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { useAIStore } from "@/stores/use-ai-store";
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
import { useMemo, useRef, useState } from "react";
import { DefaultSizeStyle, type TLDefaultSizeStyle, useEditor } from "tldraw";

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
        "flex h-9 w-9 items-center justify-center rounded-full transition-all",
        active
          ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]"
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
      className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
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
    <div className="rounded-[18px] border border-white/6 bg-white/[0.03] px-3 py-3.5">
      <div className="text-[14px] font-semibold text-white">{title}</div>
      <div className="mt-1 text-[11px] leading-4 text-white/42">{description}</div>
    </div>
  );
}

export function CanvasRailToolbar() {
  const editor = useEditor();
  const { aspectRatio, currentModel, currentVideoModel, setMediaMode, videoAspectRatio } =
    useAIStore();
  const [activePanel, setActivePanel] = useState<PanelKey>("add");
  const [hoveredPanel, setHoveredPanel] = useState<PanelKey>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const navItems = useMemo(
    () =>
      [
        { key: "add", label: "添加卡片", icon: PlusIcon },
        { key: "assets", label: "资产", icon: FolderSimpleIcon },
        { key: "tasks", label: "任务", icon: ArrowsClockwiseIcon },
        { key: "shapes", label: "图形", icon: PencilSimpleIcon },
      ] satisfies Array<{
        key: Exclude<PanelKey, null>;
        label: string;
        icon: ComponentType<{ className?: string }>;
      }>,
    [],
  );

  const createMediaPlaceholder = (mode: "image" | "video") => {
    const isVideo = mode === "video";
    const currentAspectRatio = isVideo ? videoAspectRatio : aspectRatio;
    const { width, height } = isVideo
      ? getVideoPlaceholderDimensions(currentAspectRatio)
      : getPlaceholderDimensions(currentAspectRatio);
    const position = findNonOverlappingPosition(editor, [], width, height);
    const model = isVideo ? currentVideoModel : currentModel;

    createPlaceholderShape(editor, {
      taskId: `draft-${mode}-${Date.now()}`,
      aspectRatio: currentAspectRatio,
      modelId: model.id,
      modelName: model.name,
      prompt: "",
      imageSize: "1K",
      mediaType: mode,
      source: "draft",
      name: mode === "video" ? "视频卡片" : "图片卡片",
      position: {
        x: position.x,
        y: position.y + height / 2,
        anchorLeft: true,
      },
    });
    requestAnimationFrame(() => editor.selectNone());
  };

  const openPromptForMode = (mode: "image" | "video") => {
    createMediaPlaceholder(mode);
    setMediaMode(mode);
    window.dispatchEvent(new CustomEvent("berryon:focus-generator", { detail: { mode } }));
  };

  const handleUploadClick = () => fileInputRef.current?.click();

  const handleFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    editor.putExternalContent({
      type: "files",
      files: Array.from(files),
      point: editor.getViewportPageBounds().center,
    });
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="pointer-events-none fixed inset-y-0 left-6 z-[260] hidden items-center md:flex">
        <div
          className="pointer-events-auto flex items-center gap-4"
          onMouseLeave={() => setHoveredPanel(null)}
        >
          <div className="flex w-[56px] flex-col items-center rounded-[28px] border border-white/10 bg-[#1c1c1e] px-2 py-3 shadow-[0_18px_40px_rgba(0,0,0,0.5)]">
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
            <div className="w-[292px] rounded-[24px] border border-white/10 bg-[#1c1c1e] p-3 shadow-[0_18px_40px_rgba(0,0,0,0.5)]">
              {hoveredPanel === "add" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-white/86">
                    添加卡片
                  </div>
                  <div className="space-y-0.5">
                    <PanelItem
                      icon={TextAlignLeftIcon}
                      title="文案"
                      onClick={() => createShapeAtCenter(editor, SCRIPT_SHAPE_TYPE, -220, -160)}
                    />
                    <PanelItem
                      icon={ImageIcon}
                      title="图片"
                      onClick={() => openPromptForMode("image")}
                    />
                    <PanelItem
                      icon={VideoIcon}
                      title="视频"
                      onClick={() => openPromptForMode("video")}
                    />
                    <div className="px-1 pt-2 text-[11px] font-semibold text-white/36">
                      添加资源
                    </div>
                    <PanelItem icon={UploadSimpleIcon} title="上传" onClick={handleUploadClick} />
                  </div>
                </>
              ) : null}

              {hoveredPanel === "assets" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-white/86">资产</div>
                  <PanelPlaceholder
                    title="待做"
                    description="这里后面放素材库、收藏和已生成资产。"
                  />
                </>
              ) : null}

              {hoveredPanel === "tasks" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-white/86">任务</div>
                  <PanelPlaceholder
                    title="待做"
                    description="这里后面放任务列表、执行状态和历史记录。"
                  />
                </>
              ) : null}

              {hoveredPanel === "shapes" ? (
                <>
                  <div className="mb-2.5 px-1 text-[13px] font-semibold text-white/86">图形</div>
                  <div className="space-y-0.5">
                    <PanelItem
                      icon={TextTIcon}
                      title="文本"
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
                      title="画笔"
                      onClick={() => editor.setCurrentTool("draw")}
                    />
                    <PanelItem
                      icon={VectorThreeIcon}
                      title="箭头"
                      onClick={() => editor.setCurrentTool("arrow")}
                    />
                    <PanelItem
                      icon={EraserIcon}
                      title="橡皮"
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
