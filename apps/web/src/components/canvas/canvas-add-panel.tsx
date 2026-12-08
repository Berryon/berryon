import {
  FilmStripIcon,
  ImageIcon,
  ImagesIcon,
  NotePencilIcon,
  TextTIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

/**
 * Menu behind the Image Gen chevron in the bottom creation toolbar. Each row carries the
 * shortcut the toolbar binds, so the menu doubles as a shortcut reference.
 */
export function CanvasAddPanel({
  onClose,
  onImage,
  onVideo,
  onSketch,
  onText,
  onUpload,
  onAssets,
}: {
  onClose: () => void;
  onImage: () => void;
  onVideo: () => void;
  onSketch: () => void;
  onText: () => void;
  onUpload: () => void;
  onAssets: () => void;
}) {
  const { t } = useTranslation("canvas");
  const run = (action: () => void) => () => {
    action();
    onClose();
  };
  const groups = [
    [
      {
        key: "image",
        title: t("workspaceDrawers.addMenu.imageGen"),
        description: t("workspaceDrawers.addMenu.imageGenDescription"),
        shortcut: "A",
        icon: ImageIcon,
        onClick: onImage,
      },
      {
        key: "video",
        title: t("workspaceDrawers.addMenu.videoGen"),
        description: t("workspaceDrawers.addMenu.videoGenDescription"),
        shortcut: "S",
        icon: FilmStripIcon,
        onClick: onVideo,
      },
    ],
    [
      {
        key: "sketch",
        title: t("workspaceDrawers.addMenu.sketchBoard"),
        description: t("workspaceDrawers.addMenu.sketchBoardDescription"),
        shortcut: null,
        icon: NotePencilIcon,
        onClick: onSketch,
      },
      {
        key: "text",
        title: t("workspaceDrawers.addMenu.text"),
        description: t("workspaceDrawers.addMenu.textDescription"),
        shortcut: "T",
        icon: TextTIcon,
        onClick: onText,
      },
    ],
    [
      {
        key: "upload",
        title: t("workspaceDrawers.addMenu.upload"),
        description: t("workspaceDrawers.addMenu.uploadDescription"),
        shortcut: null,
        icon: UploadSimpleIcon,
        onClick: onUpload,
      },
      {
        key: "assets",
        title: t("workspaceDrawers.addMenu.assets"),
        description: t("workspaceDrawers.addMenu.assetsDescription"),
        shortcut: null,
        icon: ImagesIcon,
        onClick: onAssets,
      },
    ],
  ];
  return (
    <div role="menu" aria-label={t("workspaceDrawers.addMenu.title")} className="space-y-1">
      {groups.map((group, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: static menu groups never reorder
          key={index}
          className={index > 0 ? "border-t border-border/60 pt-1" : undefined}
        >
          {group.map(({ key, title, description, shortcut, icon: Icon, onClick }) => (
            <button
              key={key}
              type="button"
              role="menuitem"
              onClick={run(onClick)}
              className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left transition-colors hover:bg-accent/70 focus-visible:bg-accent/70 focus-visible:outline-hidden"
            >
              <Icon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium leading-5 text-foreground">
                  {title}
                </span>
                <span className="block truncate text-[11px] leading-4 text-muted-foreground">
                  {description}
                </span>
              </span>
              {shortcut ? (
                <kbd className="shrink-0 rounded-[5px] border border-border/70 px-1.5 font-sans text-[10px] leading-4 text-muted-foreground">
                  {shortcut}
                </kbd>
              ) : null}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
