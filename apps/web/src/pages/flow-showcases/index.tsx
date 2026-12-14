import { FilmSlateIcon } from "@phosphor-icons/react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { FlowShowcaseAdminGate } from "@/components/flow-showcase/flow-showcase-admin-gate";
import { FlowShowcaseCard } from "@/components/flow-showcase/flow-showcase-card";
import { FlowShowcaseDetailDialog } from "@/components/flow-showcase/flow-showcase-detail-dialog";
import { FlowShowcaseGrid } from "@/components/flow-showcase/flow-showcase-grid";
import { AppContentShell } from "@/components/layout/app-content-shell";
import { Button } from "@/components/ui/button";
import { useFlowShowcases } from "@/hooks/use-flow-showcases";
import { useUserMe } from "@/hooks/use-user-me";
import { ROUTES } from "@/lib/routes";

const SELECTED_PARAM = "template";

/** `/flows`: finished films to watch, then clone to see how they were wired. Admin-only for now. */
export function FlowShowcasesPage() {
  const { data: user, isPending } = useUserMe();
  return (
    <FlowShowcaseAdminGate user={user} pending={isPending}>
      <FlowShowcasesGallery isAdmin={user?.isAdmin === true} />
    </FlowShowcaseAdminGate>
  );
}

function FlowShowcasesGallery({ isAdmin }: { isAdmin: boolean }) {
  const { t, i18n } = useTranslation("nodeFlow");
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [params, setParams] = useSearchParams();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const query = useFlowShowcases();
  const items = query.data?.items;
  // The open template lives in the URL so a film can be linked; replace keeps history clean.
  const selectedId = params.get(SELECTED_PARAM);
  const selected = items?.find((item) => item.id === selectedId) ?? null;
  const select = (id: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set(SELECTED_PARAM, id);
        else next.delete(SELECTED_PARAM);
        return next;
      },
      { replace: true },
    );

  return (
    <AppContentShell as="div" maxWidth="wide" spacing="compact">
      <section aria-labelledby="flow-showcases-title">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1
              id="flow-showcases-title"
              className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              {t("showcase.title")}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t("showcase.subtitle")}</p>
          </div>
          <Button asChild variant="secondary" className="shrink-0 self-start sm:self-auto">
            <Link to={ROUTES.FLOW_NEW}>
              <FilmSlateIcon aria-hidden="true" />
              {t("showcase.newCanvas")}
            </Link>
          </Button>
        </div>
        <FlowShowcaseGrid
          items={items}
          loading={query.isPending}
          error={query.isError}
          onRetry={() => void query.refetch()}
          renderCard={(showcase, index) => (
            <FlowShowcaseCard
              key={showcase.id}
              showcase={showcase}
              locale={locale}
              priority={index < 3}
              onOpen={(item, trigger) => {
                triggerRef.current = trigger;
                select(item.id);
              }}
            />
          )}
        />
      </section>
      <FlowShowcaseDetailDialog
        showcase={selected}
        locale={locale}
        isAdmin={isAdmin}
        onClose={() => select(null)}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus({ preventScroll: true });
        }}
      />
    </AppContentShell>
  );
}
