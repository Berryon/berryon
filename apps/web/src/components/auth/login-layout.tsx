import { type ReactNode, useSyncExternalStore } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { normalizeLanguage } from "@/i18n/language";
import { homeStudioStoryMedia } from "../../../marketing/data/locales/home-studio-story";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { CdnImage } from "../common/cdn-image";
import { Logo } from "../common/logo";

const desktopQuery = "(min-width: 768px)";

function subscribeToViewport(onChange: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function LoginStory() {
  const { t } = useTranslation("auth");
  const desktop = useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(desktopQuery).matches,
    () => false,
  );
  if (!desktop) return null;

  return (
    <figure className="relative col-start-1 row-start-1 overflow-hidden bg-card">
      <CdnImage
        src={homeStudioStoryMedia.lookProfile}
        alt={t("story.portrait")}
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover object-[center_34%]"
      />
      <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/5 via-50% to-transparent" />
      <figcaption className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-5 p-[clamp(1.5rem,3.5vw,4rem)] text-white">
        <div>
          <p className="text-[clamp(4rem,7vw,8rem)] font-semibold leading-[0.92] tracking-[-0.075em]">
            MONO
          </p>
          <p className="mt-3 text-sm font-medium">{t("story.caption")}</p>
        </div>
        <div className="flex gap-3">
          {(
            [
              [homeStudioStoryMedia.prototype, "story.prototype"],
              [homeStudioStoryMedia.compareDark, "story.finished"],
            ] as const
          ).map(([src, label]) => (
            <figure key={src}>
              <CdnImage
                src={src}
                alt=""
                className="size-[clamp(3.5rem,5.6vw,6rem)] rounded-md border border-white/30 object-cover"
              />
              <figcaption className="mt-2 text-xs text-white/85">{t(label)}</figcaption>
            </figure>
          ))}
        </div>
      </figcaption>
    </figure>
  );
}

export function LoginLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const { i18n } = useTranslation("auth");
  const locale = normalizeLanguage(i18n.resolvedLanguage);
  const legalLink =
    "text-foreground underline decoration-muted-foreground/60 underline-offset-4 hover:decoration-foreground focus-visible:outline-ring";
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="grid min-h-svh bg-background text-foreground md:grid-cols-2"
    >
      <LoginStory />
      <section className="flex flex-col px-6 py-8 sm:px-10 md:col-start-2 md:row-start-1 lg:px-14 lg:py-12">
        <a href="/" aria-label="Berryon" className="w-fit rounded-md focus-visible:outline-ring">
          <Logo size="lg" />
        </a>
        <div className="mx-auto my-auto w-full max-w-sm py-12">
          <h1 className="text-balance text-4xl font-semibold leading-tight tracking-[-0.045em]">
            {title}
          </h1>
          <p className="mt-2 mb-8 text-pretty text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
          {children}
        </div>
        <p className="mx-auto w-full max-w-md text-balance text-center text-xs leading-relaxed text-muted-foreground">
          <Trans
            i18nKey="auth:agreement"
            components={{
              terms: <Link to={getLocalizedPath("/terms", locale)} className={legalLink} />,
              privacy: <Link to={getLocalizedPath("/privacy", locale)} className={legalLink} />,
            }}
          />
        </p>
      </section>
    </main>
  );
}
