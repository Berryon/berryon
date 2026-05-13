import { ExploreWorkCardSkeleton } from "@/components/explore/explore-work-card";
import { Button } from "@/components/ui/button";
import { useProfileDetail } from "@/hooks/use-profile";
import { ApiError } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { ArrowLeftIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { profileHandleSchema } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { ProfileHeader } from "./profile-header";
import { ProfilePostGrid } from "./profile-post-grid";

function getApiErrorCode(error: unknown) {
  if (error instanceof ApiError) {
    return error.code;
  }

  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : undefined;
  }

  return undefined;
}

export function ProfileRoute() {
  const { handle = "" } = useParams<{ handle: string }>();
  const { t } = useTranslation("projects");
  const hasValidHandle = profileHandleSchema.safeParse(handle).success;
  const {
    data: profile,
    isPending,
    isError,
    error,
  } = useProfileDetail({
    handle: hasValidHandle ? handle : "",
    cursor: null,
    size: 50,
  });
  const errorCode = getApiErrorCode(error);
  const shouldShowNotFound = !hasValidHandle || (isError && errorCode === "NOT_FOUND");
  const shouldShowGenericError = isError && !shouldShowNotFound;

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-background text-foreground">
      <div
        className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-10"
        data-profile-handle={handle}
      >
        {hasValidHandle && isPending ? (
          <div className="space-y-8" aria-label={t("profile.loading")}>
            <section className="overflow-hidden rounded-2xl border border-border/80 bg-card/80">
              <div className="border-b border-border/70 px-4 py-3 sm:px-6">
                <div className="h-3 w-32 animate-pulse rounded bg-muted/50" />
              </div>
              <div className="flex flex-col gap-4 px-4 py-5 sm:flex-row sm:px-6">
                <div className="h-20 w-20 animate-pulse rounded-2xl bg-muted/50" />
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="h-8 w-56 max-w-full animate-pulse rounded bg-muted/50" />
                  <div className="h-4 w-28 animate-pulse rounded bg-muted/40" />
                  <div className="h-4 w-full max-w-lg animate-pulse rounded bg-muted/40" />
                </div>
              </div>
            </section>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <SpinnerGapIcon className="h-4 w-4 animate-spin" aria-hidden="true" />
              {t("profile.loading")}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {["profile-sk-1", "profile-sk-2", "profile-sk-3"].map((id) => (
                <ExploreWorkCardSkeleton key={id} />
              ))}
            </div>
          </div>
        ) : null}

        {shouldShowNotFound || (!isPending && !isError && !profile) ? (
          <section className="mx-auto flex max-w-xl flex-col items-center rounded-2xl border border-border/80 bg-card/80 px-6 py-12 text-center">
            <p className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground">
              {t("profile.notFound.eyebrow")}
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
              {t("profile.notFound.title")}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {t("profile.notFound.description")}
            </p>
            <Button asChild variant="outline" size="sm" className="mt-6">
              <Link to={ROUTES.HOME}>
                <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
                {t("profile.notFound.back")}
              </Link>
            </Button>
          </section>
        ) : null}

        {!isPending && shouldShowGenericError ? (
          <section className="mx-auto flex max-w-xl flex-col items-center rounded-2xl border border-border/80 bg-card/80 px-6 py-12 text-center">
            <p className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground">
              {t("profile.error.eyebrow")}
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
              {t("profile.error.title")}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {t("profile.error.description")}
            </p>
            <Button asChild variant="outline" size="sm" className="mt-6">
              <Link to={ROUTES.HOME}>
                <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
                {t("profile.error.back")}
              </Link>
            </Button>
          </section>
        ) : null}

        {hasValidHandle && !isPending && !isError && profile ? (
          <div className="space-y-8">
            <ProfileHeader profile={profile} />
            <ProfilePostGrid works={profile.works} isOwner={profile.isOwner} />
          </div>
        ) : null}
      </div>
    </main>
  );
}
