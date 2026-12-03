import { ArrowSquareOut, Eraser, ImageSquare, Scissors, SquaresFour } from "@phosphor-icons/react";
import { lazy, Suspense, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth-client";

const ToolDialog = lazy(() => import("./tool-dialog"));
export const shortcuts = [
  { slug: "ai-background-remover", icon: Scissors },
  { slug: "ai-background-changer", icon: ImageSquare },
  { slug: "ai-image-upscaler", icon: ArrowSquareOut },
  { slug: "ai-watermark-remover", icon: Eraser },
] as const;

export function HomeToolsRow() {
  const { data: session } = useSession();
  return session?.user.id ? <SignedInTools key={session.user.id} owner={session.user.id} /> : null;
}

function SignedInTools({ owner }: { owner: string }) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const [view, setView] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  function open(button: HTMLButtonElement, target: string) {
    trigger.current = button;
    setInitialized(true);
    setView(target);
  }
  return (
    <section aria-label={t("title")} className="space-y-3">
      <h2 className="font-semibold">{t("title")}</h2>
      <div className="flex flex-wrap gap-2">
        {shortcuts.map(({ slug, icon: Icon }) => (
          <Button key={slug} variant="outline" onClick={(event) => open(event.currentTarget, slug)}>
            <Icon />
            {t(slug)}
          </Button>
        ))}
        <Button variant="ghost" onClick={(event) => open(event.currentTarget, "directory")}>
          <SquaresFour />
          {t("all")}
        </Button>
      </div>
      {initialized && (
        <Suspense fallback={null}>
          <ToolDialog
            owner={owner}
            view={view}
            setView={setView}
            restoreFocus={() => trigger.current?.focus()}
          />
        </Suspense>
      )}
    </section>
  );
}
