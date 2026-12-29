import { lazy, Suspense, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import {
  HOME_TOOL_CATALOG,
  type HomeToolCardVisual,
  type HomeToolSlug,
} from "@/components/home-tools/home-tool-catalog";
import { AppContentShell } from "@/components/layout/app-content-shell";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const ToolDialog = lazy(() => import("@/components/home-tools/tool-dialog"));

export function ToolsPage() {
  const { data: session } = useSession();
  return session?.user.id ? <ToolsGrid key={session.user.id} owner={session.user.id} /> : null;
}

function ToolCardVisual({ visual }: { visual: HomeToolCardVisual }) {
  if (visual.kind === "split") {
    return (
      <span
        aria-hidden={true}
        className="relative h-[54px] w-[54px] shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted"
      >
        <span
          className={cn("absolute inset-0", visual.cutout && "cutout-checkerboard-dark")}
          style={{ clipPath: "inset(0 0 0 50%)" }}
        >
          <CdnImage
            src={visual.afterSrc}
            alt=""
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </span>
        <span className="absolute inset-0" style={{ clipPath: "inset(0 50% 0 0)" }}>
          <CdnImage
            src={visual.beforeSrc}
            alt=""
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </span>
        <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-foreground/85" />
      </span>
    );
  }

  return (
    <span
      aria-hidden={true}
      className="relative h-[54px] w-[54px] shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted"
    >
      <CdnImage
        src={visual.src}
        alt=""
        loading="eager"
        decoding="async"
        className="h-full w-full object-cover"
      />
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-1 pb-1 pt-2.5 text-center font-mono text-[9px] font-semibold leading-none tracking-tight text-white">
        {visual.badge}
      </span>
    </span>
  );
}

function ToolsGrid({ owner }: { owner: string }) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const [view, setView] = useState<HomeToolSlug | "history" | null>(null);
  const [initialized, setInitialized] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function open(button: HTMLButtonElement, target: HomeToolSlug) {
    trigger.current = button;
    setInitialized(true);
    setView(target);
  }

  return (
    <AppContentShell maxWidth="6xl" spacing="none" className="pt-2" data-tools-page>
      <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {HOME_TOOL_CATALOG.map((tool) => {
          const isAi = tool.kind === "ai";
          return (
            <button
              key={tool.slug}
              type="button"
              data-home-tool-card={tool.slug}
              onClick={(event) => open(event.currentTarget, tool.slug)}
              className="group flex min-h-[74px] w-full items-center gap-3 rounded-xl border border-border/70 bg-card px-2.5 py-2 text-left transition-colors hover:border-foreground/25 hover:bg-accent/45 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ToolCardVisual visual={tool.cardVisual} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold leading-tight text-foreground">
                    {t(tool.slug)}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                      isAi
                        ? "bg-primary/12 text-primary"
                        : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
                    )}
                  >
                    {isAi ? t("badges.ai") : t("badges.local")}
                  </span>
                </span>
                <span className="mt-1.5 block truncate text-[11.5px] leading-snug text-muted-foreground">
                  {t(`descriptions.${tool.slug}`)}
                </span>
              </span>
            </button>
          );
        })}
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
    </AppContentShell>
  );
}
