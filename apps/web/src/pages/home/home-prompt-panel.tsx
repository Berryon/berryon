import { Button } from "@/components/ui/button";
import { getModelIcon } from "@/lib/model-icons";
import { cn } from "@/lib/utils";
import { IMAGE_MODELS, VIDEO_MODELS } from "@/stores/use-ai-store";
import { ArrowRight, Image, ImagesSquare, Plus, Sparkle, VideoCamera } from "@phosphor-icons/react";
import type { ImageModelConfig, VideoModelConfig } from "@repo/shared";
import { motion } from "framer-motion";
import type { MutableRefObject } from "react";

function ConsoleSegmentButton({
  active,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm transition-colors",
        active
          ? "border-border bg-accent text-foreground"
          : "border-border/70 bg-secondary/55 text-muted-foreground hover:border-border hover:bg-accent/80 hover:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

interface HomePromptPanelProps {
  language: "zh-CN" | "en";
  title: string;
  description: string;
  heroLeadTitle: string;
  heroLeadDescription: string;
  currentPrompt: string;
  setCurrentPrompt: (value: string) => void;
  mediaMode: "image" | "video";
  setMediaMode: (value: "image" | "video") => void;
  currentModel: ImageModelConfig;
  setCurrentModel: (model: ImageModelConfig) => void;
  currentVideoModel: VideoModelConfig;
  setCurrentVideoModel: (model: VideoModelConfig) => void;
  aspectRatio: string;
  setAspectRatio: (value: any) => void;
  imageSize: "0.5K" | "1K" | "2K" | "4K";
  setImageSize: (value: "0.5K" | "1K" | "2K" | "4K") => void;
  videoAspectRatio: "16:9" | "9:16" | "1:1";
  setVideoAspectRatio: (value: "16:9" | "9:16" | "1:1") => void;
  videoDuration: number;
  setVideoDuration: (value: number) => void;
  referenceFiles: File[];
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  setReferenceFiles: (files: File[]) => void;
  isCreating: boolean;
  onCreate: () => void;
  onCreateBlank: () => void;
}

export function HomePromptPanel({
  language,
  title,
  description,
  heroLeadTitle,
  heroLeadDescription,
  currentPrompt,
  setCurrentPrompt,
  mediaMode,
  setMediaMode,
  currentModel,
  setCurrentModel,
  currentVideoModel,
  setCurrentVideoModel,
  aspectRatio,
  setAspectRatio,
  imageSize,
  setImageSize,
  videoAspectRatio,
  setVideoAspectRatio,
  videoDuration,
  setVideoDuration,
  referenceFiles,
  fileInputRef,
  setReferenceFiles,
  isCreating,
  onCreate,
  onCreateBlank,
}: HomePromptPanelProps) {
  const activeModel = mediaMode === "video" ? currentVideoModel : currentModel;
  const activeIcon = getModelIcon(activeModel.id, activeModel.provider);
  const ActiveModelIcon = activeIcon.Color;
  const aspectRatioValue = mediaMode === "video" ? videoAspectRatio : aspectRatio;
  const qualityValue = mediaMode === "video" ? `${videoDuration}s` : imageSize;
  const referenceSummary =
    referenceFiles.length > 0
      ? language === "zh-CN"
        ? `已选择 ${referenceFiles.length} 张参考图`
        : `${referenceFiles.length} reference image${referenceFiles.length > 1 ? "s" : ""}`
      : language === "zh-CN"
        ? "添加参考图"
        : "Add reference";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="relative"
    >
      <div className="relative max-w-5xl space-y-8">
        <div className="space-y-4">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">
            {language === "zh-CN" ? "创作工作台" : "Creative Workstation"}
          </p>
          <div className="max-w-4xl space-y-4">
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl xl:text-[3.6rem]">
              {title}
            </h1>
            <p className="max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              {description}
            </p>
          </div>
        </div>

        <div className="border-t border-border/70 pt-5">
          <div className="flex items-start gap-4">
            <div className="hidden h-12 w-12 items-center justify-center rounded-2xl border border-border/70 bg-secondary/55 text-muted-foreground sm:flex">
              <Sparkle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">{heroLeadTitle}</p>
              <p className="mt-1 text-sm text-muted-foreground">{heroLeadDescription}</p>
            </div>
          </div>

          <div className="mt-5 rounded-[28px] border border-border/80 bg-card/95 p-4 sm:p-5">
            <div className="relative">
              <Sparkle className="pointer-events-none absolute left-5 top-5 h-5 w-5 text-muted-foreground" />
              <textarea
                value={currentPrompt}
                onChange={(e) => setCurrentPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && currentPrompt.trim()) {
                    e.preventDefault();
                    onCreate();
                  }
                }}
                placeholder={
                  language === "zh-CN"
                    ? "一个带有漂浮岛屿的梦幻风景……"
                    : "A dreamy landscape with floating islands..."
                }
                className="min-h-[220px] w-full resize-none rounded-[24px] border border-border/70 bg-secondary/45 pl-14 pr-5 pt-4 text-[1.125rem] leading-8 text-foreground outline-none placeholder:text-muted-foreground/80"
              />
            </div>

            <div className="mt-4 border-t border-border/70 pt-4">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <div className="flex flex-1 flex-col gap-3">
                  <div className="flex flex-wrap gap-2">
                    <ConsoleSegmentButton
                      onClick={() => setMediaMode("image")}
                      active={mediaMode === "image"}
                    >
                      <ImagesSquare className="h-4 w-4" />
                      {language === "zh-CN" ? "图片" : "Image"}
                    </ConsoleSegmentButton>
                    <ConsoleSegmentButton
                      onClick={() => setMediaMode("video")}
                      active={mediaMode === "video"}
                    >
                      <VideoCamera className="h-4 w-4" />
                      {language === "zh-CN" ? "视频" : "Video"}
                    </ConsoleSegmentButton>
                    <ConsoleSegmentButton onClick={() => fileInputRef.current?.click()}>
                      <Image className="h-4 w-4" />
                      {referenceSummary}
                    </ConsoleSegmentButton>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => setReferenceFiles(Array.from(e.target.files ?? []))}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <label className="flex h-11 min-w-[220px] items-center gap-2 rounded-xl border border-border/70 bg-secondary/55 px-3.5 text-sm text-foreground">
                      <ActiveModelIcon size={16} />
                      <span className="text-muted-foreground">
                        {language === "zh-CN" ? "模型" : "Model"}
                      </span>
                      <select
                        value={activeModel.id}
                        onChange={(e) => {
                          if (mediaMode === "video") {
                            const nextModel = VIDEO_MODELS.find(
                              (model) => model.id === e.target.value,
                            );
                            if (nextModel) setCurrentVideoModel(nextModel);
                            return;
                          }
                          const nextModel = IMAGE_MODELS.find(
                            (model) => model.id === e.target.value,
                          );
                          if (nextModel) setCurrentModel(nextModel);
                        }}
                        className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                      >
                        {(mediaMode === "video" ? VIDEO_MODELS : IMAGE_MODELS).map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex h-11 items-center gap-2 rounded-xl border border-border/70 bg-secondary/55 px-3.5 text-sm text-foreground">
                      <span className="text-muted-foreground">
                        {language === "zh-CN" ? "比例" : "Ratio"}
                      </span>
                      <select
                        value={aspectRatioValue}
                        onChange={(e) => {
                          if (mediaMode === "video") {
                            setVideoAspectRatio(e.target.value as "16:9" | "9:16" | "1:1");
                            return;
                          }
                          setAspectRatio(e.target.value);
                        }}
                        className="bg-transparent text-sm outline-none"
                      >
                        {(mediaMode === "video"
                          ? currentVideoModel.supportedAspectRatios
                          : currentModel.supportedAspectRatios
                        ).map((ratio) => (
                          <option key={ratio} value={ratio}>
                            {ratio}
                          </option>
                        ))}
                      </select>
                    </label>

                    {mediaMode === "video" ? (
                      <label className="flex h-11 items-center gap-2 rounded-xl border border-border/70 bg-secondary/55 px-3.5 text-sm text-foreground">
                        <span className="text-muted-foreground">
                          {language === "zh-CN" ? "时长" : "Duration"}
                        </span>
                        <select
                          value={videoDuration}
                          onChange={(e) => setVideoDuration(Number(e.target.value))}
                          className="bg-transparent text-sm outline-none"
                        >
                          {currentVideoModel.supportedDurations.map((duration) => (
                            <option key={duration} value={duration}>
                              {duration}s
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <label className="flex h-11 items-center gap-2 rounded-xl border border-border/70 bg-secondary/55 px-3.5 text-sm text-foreground">
                        <span className="text-muted-foreground">
                          {language === "zh-CN" ? "清晰度" : "Quality"}
                        </span>
                        <select
                          value={imageSize}
                          onChange={(e) =>
                            setImageSize(e.target.value as "0.5K" | "1K" | "2K" | "4K")
                          }
                          className="bg-transparent text-sm outline-none"
                        >
                          {currentModel.supportedSizes.map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={onCreateBlank}
                  className="h-11 rounded-xl border-border/70 bg-secondary/55 px-4"
                >
                  <Plus className="mr-1 h-4 w-4" />
                  {language === "zh-CN" ? "新建空白项目" : "New blank project"}
                </Button>
                <Button
                  onClick={onCreate}
                  disabled={!currentPrompt.trim() || isCreating}
                  className="h-11 rounded-xl px-5"
                >
                  {isCreating
                    ? language === "zh-CN"
                      ? "创建中..."
                      : "Creating..."
                    : language === "zh-CN"
                      ? "创建"
                      : "Create"}
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs leading-6 text-muted-foreground">
                <span>
                  {language === "zh-CN"
                    ? "描述你想生成的画面、主体与风格。按 Enter 直接创建，Shift + Enter 换行。"
                    : "Describe the scene, subject, and style you want. Press Enter to create, Shift + Enter for a new line."}
                </span>
                <span>
                  {language === "zh-CN" ? "当前配置" : "Current setup"}: {activeModel.name} ·{" "}
                  {aspectRatioValue} · {qualityValue}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
