import { CalendarBlank, FolderOpen, UserCircle } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Skeleton } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { useAcceptReviewInvitation, useSharedReviewProjects } from "@/hooks/use-project-sharing";
import { formatDate } from "@/i18n/format";
import { getReviewRoute } from "@/lib/routes";

export function SharedProjects() {
  const { t, i18n } = useTranslation("sharing");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const navigate = useNavigate();
  const shared = useSharedReviewProjects();
  const accept = useAcceptReviewInvitation();

  if (shared.isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
        {["shared-skeleton-1", "shared-skeleton-2", "shared-skeleton-3"].map((id) => (
          <Skeleton key={id} className="h-40 rounded-xl" />
        ))}
      </div>
    );
  }

  if (shared.isError) {
    return (
      <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-10 text-center">
        <CardTitle className="text-lg">{t("shared.loadError")}</CardTitle>
        <Button className="mt-5" variant="outline" onClick={() => shared.refetch()}>
          {t("shared.retry")}
        </Button>
      </Card>
    );
  }

  const projects = shared.data?.projects ?? [];
  const invitations = shared.data?.invitations ?? [];
  if (projects.length === 0 && invitations.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-12 text-center">
        <FolderOpen className="h-12 w-12 text-muted-foreground" />
        <CardTitle className="mt-4 text-xl">{t("shared.emptyTitle")}</CardTitle>
        <CardDescription className="mt-1">{t("shared.emptyDescription")}</CardDescription>
      </Card>
    );
  }

  const handleAccept = async (invitationId: string, projectId: string) => {
    try {
      await accept.mutateAsync({ invitationId });
      navigate(getReviewRoute(projectId));
    } catch {
      // The shared API client presents the server error.
    }
  };

  return (
    <div className="space-y-7">
      {invitations.length > 0 ? (
        <section aria-labelledby="pending-review-invitations">
          <h2 id="pending-review-invitations" className="mb-3 text-sm font-medium">
            {t("shared.pendingTitle")}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {invitations.map((invitation) => {
              const isAccepting =
                accept.isPending && accept.variables?.invitationId === invitation.invitationId;
              return (
                <Card key={invitation.invitationId} className="border-white/10 bg-white/2">
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted">
                        <UserCircle className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{invitation.projectName}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t("shared.invitedBy", { name: invitation.owner.name })}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t("shared.expires", {
                            date: formatDate(invitation.expiresAt, language),
                          })}
                        </p>
                      </div>
                    </div>
                    <Button
                      className="mt-4 w-full"
                      size="sm"
                      disabled={accept.isPending || !invitation.emailMatches}
                      onClick={() => handleAccept(invitation.invitationId, invitation.projectId)}
                    >
                      {isAccepting ? t("shared.accepting") : t("shared.accept")}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      {projects.length > 0 ? (
        <section aria-labelledby="shared-review-projects">
          <h2 id="shared-review-projects" className="mb-3 text-sm font-medium">
            {t("shared.projectsTitle")}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <Link key={project.id} to={getReviewRoute(project.id)}>
                <Card className="group h-full border-white/10 bg-white/2 transition-colors hover:bg-white/5">
                  <CardContent className="p-4">
                    <div className="flex h-28 items-center justify-center rounded-lg bg-muted/50">
                      <FolderOpen className="h-8 w-8 text-muted-foreground/60" />
                    </div>
                    <p className="mt-3 truncate text-sm font-medium">{project.name}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <UserCircle className="h-3.5 w-3.5" />
                      {t("shared.ownedBy", { name: project.owner.name })}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarBlank className="h-3.5 w-3.5" />
                      {t("shared.updated", { date: formatDate(project.updatedAt, language) })}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
