import { FilmSlateIcon, type Icon, ImageSquareIcon, UserFocusIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { StarterCard } from "@/components/canvas/canvas-starter-card";

export const NODE_FLOW_IDEAS = ["ad", "story", "photo"] as const;
export type NodeFlowIdea = (typeof NODE_FLOW_IDEAS)[number];

const ICONS: Record<NodeFlowIdea, Icon> = {
  ad: FilmSlateIcon,
  story: UserFocusIcon,
  photo: ImageSquareIcon,
};

export function NodeFlowEmptyState({
  agentOpen,
  onIdea,
}: {
  agentOpen: boolean;
  onIdea: (prompt: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  if (agentOpen)
    return (
      <p className="pointer-events-none absolute inset-x-6 top-1/2 z-40 -translate-y-1/2 text-balance text-center text-sm text-muted-foreground">
        {t("emptyCanvas.agentHint")}
      </p>
    );
  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-y-auto px-6 pt-20 pb-28 max-md:pb-48">
      <div className="pointer-events-auto my-auto w-full max-w-3xl">
        <h2 className="text-center text-2xl font-semibold tracking-tight text-foreground">
          {t("emptyCanvas.title")}
        </h2>
        <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
          {NODE_FLOW_IDEAS.map((idea) => (
            <StarterCard
              key={idea}
              icon={ICONS[idea]}
              title={t(`emptyCanvas.ideas.${idea}.title`)}
              description={t(`emptyCanvas.ideas.${idea}.description`)}
              onClick={() => onIdea(t(`emptyCanvas.ideas.${idea}.prompt`))}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
