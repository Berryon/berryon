import { ArrowRight } from "@phosphor-icons/react";
import { lazy, Suspense, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { useSession } from "@/lib/auth-client";

const ToolDialog = lazy(() => import("./tool-dialog"));

export const shortcuts = [
  {
    slug: "ai-background-remover",
    beforeSrc: "/ai-background-remover/samoyed-fur-original.webp",
    afterSrc: "/ai-background-remover/samoyed-fur-cutout.webp",
    cutout: true,
  },
  {
    slug: "ai-background-changer",
    beforeSrc: "/ai-product-photography/source-01.webp",
    afterSrc: "/ai-product-photography/result-01-lifestyle.webp",
    cutout: false,
  },
  {
    slug: "ai-image-upscaler",
    beforeSrc: "/home-capabilities/upscale-before.webp",
    afterSrc: "/home-capabilities/upscale-after.webp",
    cutout: false,
  },
  {
    slug: "ai-watermark-remover",
    beforeSrc: "/ai-watermark-remover/sneaker-proof-before.webp",
    afterSrc: "/ai-watermark-remover/sneaker-proof-after.webp",
    cutout: false,
  },
] as const;

export function HomeToolsRow() {
  const { data: session } = useSession();
  return session?.user.id ? <SignedInTools key={session.user.id} owner={session.user.id} /> : null;
}

function ToolBeforeAfterThumb({
  beforeSrc,
  afterSrc,
  cutout,
}: {
  beforeSrc: string;
  afterSrc: string;
  cutout: boolean;
}) {
  return (
    <span
      aria-hidden={true}
      className="relative h-[52px] w-[52px] shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted"
    >
      <span
        className={`absolute inset-0 ${cutout ? "cutout-checkerboard-dark" : ""}`}
        style={{ clipPath: "inset(0 0 0 50%)" }}
      >
        <CdnImage
          src={afterSrc}
          alt=""
          loading="eager"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </span>
      <span className="absolute inset-0" style={{ clipPath: "inset(0 50% 0 0)" }}>
        <CdnImage
          src={beforeSrc}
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
    <section aria-label={t("title")} data-home-tools-section>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">{t("title")}</h2>
        <p className="text-xs text-muted-foreground">{t("subtitle")}</p>
        <button
          type="button"
          onClick={(event) => open(event.currentTarget, "directory")}
          className="ml-auto inline-flex items-center gap-1 rounded-md text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>{t("all")}</span>
          <ArrowRight size={12} aria-hidden={true} />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {shortcuts.map(({ slug, beforeSrc, afterSrc, cutout }) => (
          <button
            key={slug}
            type="button"
            data-home-tool-card={slug}
            onClick={(event) => open(event.currentTarget, slug)}
            className="group flex min-h-[70px] w-full items-center gap-3 rounded-xl border border-border/70 bg-card px-2.5 py-2 text-left transition-colors hover:border-border hover:bg-accent/45 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ToolBeforeAfterThumb beforeSrc={beforeSrc} afterSrc={afterSrc} cutout={cutout} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-tight text-foreground">
                {t(slug)}
              </span>
              <span className="mt-1 block truncate text-[11.5px] leading-snug text-muted-foreground">
                {t(`descriptions.${slug}`)}
              </span>
            </span>
          </button>
        ))}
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
