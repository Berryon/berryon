import { CheckCircle, EnvelopeSimple, WarningCircle } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import { Skeleton } from "@/components/common/berryon-loader";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAcceptReviewInvitation, useReviewInvitationPreview } from "@/hooks/use-project-sharing";
import { formatDate } from "@/i18n/format";
import { authClient, useSession } from "@/lib/auth-client";
import { getReviewRoute, ROUTES } from "@/lib/routes";

export function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["sharing", "common"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const { data: session, isPending: sessionPending } = useSession();
  const preview = useReviewInvitationPreview({ token }, Boolean(token));
  const accept = useAcceptReviewInvitation();
  const [accountError, setAccountError] = useState(false);

  const goToLogin = () => navigate(ROUTES.LOGIN, { state: { from: location } });

  const switchAccount = async () => {
    setAccountError(false);
    const result = await authClient.signOut();
    if (result.error) {
      setAccountError(true);
      return;
    }
    goToLogin();
  };

  const acceptInvitation = async () => {
    if (!token || !preview.data) return;
    try {
      await accept.mutateAsync({ token });
      navigate(getReviewRoute(preview.data.projectId), { replace: true });
    } catch {
      // The shared API client presents the server error.
    }
  };

  let content: ReactNode;
  if (!token) {
    content = (
      <StatusContent
        icon={<WarningCircle className="h-7 w-7" />}
        title={t("sharing:invite.missingTitle")}
        description={t("sharing:invite.missingDescription")}
        action={
          <Button onClick={() => navigate(ROUTES.HOME)}>{t("sharing:invite.backHome")}</Button>
        }
      />
    );
  } else if (preview.isLoading || sessionPending) {
    content = <Skeleton className="h-64 rounded-xl" aria-hidden="false" aria-busy="true" />;
  } else if (preview.isError || !preview.data) {
    content = (
      <StatusContent
        icon={<WarningCircle className="h-7 w-7" />}
        title={t("sharing:invite.invalidTitle")}
        description={t("sharing:invite.invalidDescription")}
        action={
          <Button onClick={() => navigate(ROUTES.HOME)}>{t("sharing:invite.backHome")}</Button>
        }
      />
    );
  } else {
    const invitation = preview.data;
    const summary = (
      <div className="rounded-xl border border-border bg-muted/35 p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <EnvelopeSimple className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {t("sharing:invite.invitedBy", {
                name: invitation.owner.name,
                email: invitation.maskedEmail,
              })}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sharing:invite.expires", {
                date: formatDate(invitation.expiresAt, language),
              })}
            </p>
          </div>
        </div>
      </div>
    );

    if (!session) {
      content = (
        <>
          <StatusContent
            icon={<EnvelopeSimple className="h-7 w-7" />}
            title={t("sharing:invite.signInTitle")}
            description={t("sharing:invite.signInDescription", {
              email: invitation.maskedEmail,
            })}
            action={<Button onClick={goToLogin}>{t("sharing:invite.signIn")}</Button>}
          />
          {summary}
        </>
      );
    } else if (invitation.canView) {
      content = (
        <>
          <StatusContent
            icon={<CheckCircle className="h-7 w-7" />}
            title={t("sharing:invite.accessTitle")}
            description={t("sharing:invite.accessDescription")}
            action={
              <Button onClick={() => navigate(getReviewRoute(invitation.projectId))}>
                {t("sharing:invite.open")}
              </Button>
            }
          />
          {summary}
        </>
      );
    } else if (!session.user.emailVerified) {
      content = (
        <>
          <StatusContent
            icon={<WarningCircle className="h-7 w-7" />}
            title={t("sharing:invite.unverifiedTitle")}
            description={t("sharing:invite.unverifiedDescription", {
              email: invitation.maskedEmail,
            })}
            action={<Button onClick={switchAccount}>{t("sharing:invite.switchAccount")}</Button>}
          />
          {summary}
        </>
      );
    } else if (!invitation.emailMatches) {
      content = (
        <>
          <StatusContent
            icon={<WarningCircle className="h-7 w-7" />}
            title={t("sharing:invite.wrongAccountTitle")}
            description={t("sharing:invite.wrongAccountDescription", {
              currentEmail: session.user.email,
              invitedEmail: invitation.maskedEmail,
            })}
            action={<Button onClick={switchAccount}>{t("sharing:invite.switchAccount")}</Button>}
          />
          {accountError ? (
            <p className="text-center text-sm text-destructive">{t("common:errors.unexpected")}</p>
          ) : null}
          {summary}
        </>
      );
    } else {
      content = (
        <>
          <StatusContent
            icon={<EnvelopeSimple className="h-7 w-7" />}
            title={t("sharing:invite.title", { project: invitation.projectName })}
            description={t("sharing:invite.description")}
            action={
              <Button onClick={acceptInvitation} disabled={accept.isPending}>
                {accept.isPending ? t("sharing:invite.accepting") : t("sharing:invite.accept")}
              </Button>
            }
          />
          {summary}
        </>
      );
    }
  }

  return (
    <main className="min-h-dvh bg-background px-4 py-8 text-foreground sm:py-14">
      <div className="mx-auto w-full max-w-lg">
        <button
          type="button"
          className="mx-auto mb-6 block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => navigate(ROUTES.HOME)}
          aria-label={t("sharing:invite.backHome")}
        >
          <Logo className="h-8" />
        </button>
        <Card className="border-white/10 bg-card/75 backdrop-blur-xl">
          <CardHeader className="text-center">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
              {t("sharing:invite.eyebrow")}
            </p>
          </CardHeader>
          <CardContent className="space-y-5">{content}</CardContent>
        </Card>
      </div>
    </main>
  );
}

function StatusContent({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <div className="text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <CardTitle className="mt-4 text-xl leading-tight">{title}</CardTitle>
      <CardDescription className="mx-auto mt-2 max-w-sm leading-relaxed">
        {description}
      </CardDescription>
      <div className="mt-5">{action}</div>
    </div>
  );
}
