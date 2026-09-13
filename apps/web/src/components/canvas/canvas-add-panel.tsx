import {
  CaretRightIcon,
  FilmStripIcon,
  ImageIcon,
  ImagesIcon,
  NotePencilIcon,
  TextTIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { PanelHeader } from "./rail-panel-chrome";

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
  const groups = [
    {
      title: t("rail.copy.generate"),
      items: [
        {
          title: t("rail.copy.image"),
          description: t("rail.copy.imageDescription"),
          icon: ImageIcon,
          onClick: onImage,
        },
        {
          title: t("rail.copy.video"),
          description: t("rail.copy.videoDescription"),
          icon: FilmStripIcon,
          onClick: onVideo,
        },
      ],
    },
    {
      title: t("rail.copy.drawAndWrite"),
      items: [
        {
          title: t("rail.copy.sketch"),
          description: t("rail.copy.sketchDescription"),
          icon: NotePencilIcon,
          onClick: onSketch,
        },
        {
          title: t("rail.copy.text"),
          description: t("rail.copy.textDescription"),
          icon: TextTIcon,
          onClick: onText,
        },
      ],
    },
    {
      title: t("rail.copy.addResources"),
      items: [
        {
          title: t("rail.copy.upload"),
          description: t("rail.copy.uploadDescription"),
          icon: UploadSimpleIcon,
          onClick: onUpload,
        },
        {
          title: t("rail.copy.library"),
          description: t("rail.copy.libraryDescription"),
          icon: ImagesIcon,
          onClick: onAssets,
        },
      ],
    },
  ];
  return (
    <>
      <PanelHeader title={t("rail.copy.title")} onClose={onClose} />
      <p className="px-1 text-xs leading-5 text-muted-foreground">{t("rail.copy.subtitle")}</p>
      <div className="mt-3 space-y-3">
        {groups.map((group) => (
          <section key={group.title}>
            <h3 className="mb-1 px-2 text-[10px] font-medium tracking-wide text-muted-foreground">
              {group.title}
            </h3>
            {group.items.map(({ title, description, icon: Icon, onClick }) => (
              <button
                key={title}
                type="button"
                onClick={onClick}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-accent/65 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium leading-5 text-foreground">
                    {title}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                    {description}
                  </span>
                </span>
                <CaretRightIcon
                  className="h-3 w-3 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            ))}
          </section>
        ))}
      </div>
      <p className="mt-3 border-t border-border/70 px-1 pt-3 text-[11px] leading-4 text-muted-foreground">
        {t("rail.copy.dropHint")}
      </p>
    </>
  );
}
