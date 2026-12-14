import { FilmSlateIcon } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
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

function withoutSelection(current: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete(SELECTED_PARAM);
  return next;
}

/** Router state marking a `?template=` entry the gallery pushed itself, so closing can go back. */
interface GalleryLocationState {
  showcaseFromGallery?: boolean;
}

function FlowShowcasesGallery({ isAdmin }: { isAdmin: boolean }) {
  const { t, i18n } = useTranslation("nodeFlow");
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const query = useFlowShowcases();
  const items = query.data?.items;
  const selectedId = params.get(SELECTED_PARAM);
  const selected = items?.find((item) => item.id === selectedId) ?? null;
  const openedFromGallery = (location.state as GalleryLocationState | null)?.showcaseFromGallery;

  const dropSelection = () => setParams(withoutSelection, { replace: true });
  // Opening from a card pushes an entry, so Back closes the dialog instead of leaving `/flows`.
  const open = (id: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(SELECTED_PARAM, id);
        return next;
      },
      { state: { showcaseFromGallery: true } satisfies GalleryLocationState },
    );
  // Closing mirrors Back when this entry was pushed; a deep link has nothing behind it to return
  // to, so it swaps the param out in place.
  const close = () => {
    if (openedFromGallery) navigate(-1);
    else dropSelection();
  };

  // A `?template=` id that is unknown, or no longer visible, drops the param and says so. Ids seen
  // in the list are remembered so a template deleted from the open dialog is not reported as missing.
  const seenIds = useRef(new Set<string>());
  for (const item of items ?? []) seenIds.current.add(item.id);
  const unavailable =
    query.isSuccess && selectedId !== null && !selected && !seenIds.current.has(selectedId);
  useEffect(() => {
    if (!unavailable) return;
    toast.info(t("showcase.unavailable"), { id: "flow-showcase-unavailable" });
    setParams(withoutSelection, { replace: true });
  }, [unavailable, t, setParams]);

  return (
    <AppContentShell as="div" maxWidth="wide" spacing="compact">
      <section aria-labelledby="flow-showcases-title">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {t("showcase.eyebrow")}
            </p>
            <h1
              id="flow-showcases-title"
              className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              {t("showcase.title")}
            </h1>
          </div>
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end lg:gap-6">
            <p className="max-w-md text-sm text-muted-foreground">{t("showcase.subtitle")}</p>
            <Button asChild variant="secondary" className="shrink-0 self-start lg:self-auto">
              <Link to={ROUTES.FLOW_NEW}>
                <FilmSlateIcon aria-hidden="true" />
                {t("showcase.newCanvas")}
              </Link>
            </Button>
          </div>
        </div>
        <FlowShowcaseGrid
          items={items}
          loading={query.isPending}
          error={query.isError}
          onRetry={() => void query.refetch()}
          renderCard={(showcase, index, layout) => (
            <FlowShowcaseCard
              key={showcase.id}
              showcase={showcase}
              locale={locale}
              priority={index < 3}
              coverSizes={layout.coverSizes}
              onOpen={(item, trigger) => {
                triggerRef.current = trigger;
                open(item.id);
              }}
            />
          )}
        />
      </section>
      <FlowShowcaseDetailDialog
        showcase={selected}
        locale={locale}
        isAdmin={isAdmin}
        onClose={close}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus({ preventScroll: true });
        }}
      />
    </AppContentShell>
  );
}
