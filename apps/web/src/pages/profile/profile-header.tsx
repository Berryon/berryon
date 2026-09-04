import { CdnImage } from "@/components/common/cdn-image";
import { cn } from "@/lib/utils";
import { ArrowSquareOut, LinkSimple } from "@phosphor-icons/react";
import type { ProfileDetail } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { ProfileOwnerMenu } from "./profile-owner-menu";

interface ProfileHeaderProps {
  profile: ProfileDetail;
}

function getDisplayName(profile: ProfileDetail) {
  return profile.name?.trim() || `@${profile.handle}`;
}

function getAvatarFallback(profile: ProfileDetail) {
  const source = profile.name?.trim() || profile.handle;
  return source.slice(0, 1).toUpperCase();
}

function getWebsiteLabel(website: string) {
  try {
    const url = new URL(website);
    return url.host.replace(/^www\./, "");
  } catch {
    return website;
  }
}

export function ProfileHeader({ profile }: ProfileHeaderProps) {
  const { t } = useTranslation("projects");
  const displayName = getDisplayName(profile);

  return (
    <section className="overflow-hidden rounded-2xl border border-border/80 bg-card/80 shadow-[0_28px_60px_rgba(0,0,0,0.28)] backdrop-blur-xl">
      <div className="border-b border-border/70 bg-background/40 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
          <LinkSimple className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("profile.header.eyebrow")}</span>
        </div>
      </div>

      <div className="flex flex-col gap-5 px-4 py-5 sm:px-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border/80 bg-muted/40 text-2xl font-semibold text-foreground">
            {profile.image ? (
              <CdnImage
                src={profile.image}
                alt={t("profile.header.avatarAlt", { name: displayName })}
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span aria-hidden="true">{getAvatarFallback(profile)}</span>
            )}
          </div>

          <div className="min-w-0">
            <h1 className="wrap-break-word text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {displayName}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">@{profile.handle}</p>

            {profile.bio ? (
              <p className="mt-4 max-w-2xl whitespace-pre-line text-sm leading-6 text-foreground/90">
                {profile.bio}
              </p>
            ) : null}

            <div
              className={cn(
                "mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground",
                !profile.bio && "mt-3",
              )}
            >
              <span className="font-medium text-foreground">
                {t("profile.header.postCount", { count: profile.postCount })}
              </span>
              {profile.website ? (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-md text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <span className="truncate">{getWebsiteLabel(profile.website)}</span>
                  <ArrowSquareOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="sr-only">{t("profile.header.openWebsite")}</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>

        {profile.isOwner ? <ProfileOwnerMenu handle={profile.handle} /> : null}
      </div>
    </section>
  );
}
