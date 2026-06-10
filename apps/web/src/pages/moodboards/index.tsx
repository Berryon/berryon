import { MoodboardLibraryView } from "@/components/moodboards/moodboard-library-view";
import { useTranslation } from "react-i18next";

export function MoodboardsPage() {
  const { t } = useTranslation("assets");

  return (
    <section className="flex h-[calc(100vh-104px)] min-h-[640px] w-full flex-col overflow-hidden">
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border/70 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {t("moodboards.page.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("moodboards.page.subtitle")}</p>
        </div>
      </div>
      <MoodboardLibraryView />
    </section>
  );
}
