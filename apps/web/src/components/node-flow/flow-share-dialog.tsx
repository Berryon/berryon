import { CheckIcon, LinkSimpleIcon, ShareNetworkIcon } from "@phosphor-icons/react";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PanelHeader } from "@/components/canvas/rail-panel-chrome";
import { useConfirm } from "@/components/common/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Shimmer } from "@/components/ui/shimmer";
import { Switch } from "@/components/ui/switch";
import { quietApi, unwrap } from "@/lib/api";
import { accountRequest, useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";

export function FlowShareDialog({ projectId }: { projectId: string }) {
  const { t } = useTranslation("nodeFlow");
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={setAnchor}
          type="button"
          size="sm"
          variant={open ? "secondary" : "default"}
          className="h-10 rounded-full px-3"
          aria-label={t("sharing.share")}
        >
          <ShareNetworkIcon />
          <span className="hidden lg:inline">{t("sharing.share")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        collisionBoundary={anchor?.closest(".node-flow-canvas")}
        style={{ zIndex: 260 }}
        className="max-h-[var(--radix-popover-content-available-height)] w-[min(352px,calc(100vw-24px))] overflow-y-auto rounded-2xl border-border/80 bg-popover/95 p-3 backdrop-blur-md motion-reduce:animate-none!"
        onInteractOutside={(event) => {
          if (event.target instanceof Element && event.target.closest('[role="alertdialog"]'))
            event.preventDefault();
        }}
        aria-label={t("sharing.title")}
      >
        <Suspense fallback={t("sharing.title")}>
          <PanelHeader title={t("sharing.title")} onClose={() => setOpen(false)} />
        </Suspense>
        <div className="space-y-3 px-1 pb-1 text-[13px]">
          <p className="text-xs leading-5 text-muted-foreground">{t("sharing.hint")}</p>
          {open && <ShareSettings key={projectId} projectId={projectId} />}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ShareSettings({ projectId }: { projectId: string }) {
  const { t } = useTranslation("nodeFlow");
  const { data: session } = useSession();
  const userId = session?.user.id;
  const confirm = useConfirm();
  const live = useRef(false);
  const currentUser = useRef(userId);
  currentUser.current = userId;
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const [copied, setCopied] = useState("");
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 2200);
    return () => clearTimeout(timer);
  }, [copied]);
  const copyId = useId();
  const client = useQueryClient();
  const queryKey = ["flow-sharing", projectId, userId];
  const link = quietApi.api["project-review"].flow.link;
  const updating = useIsMutating({ mutationKey: queryKey }) > 0;
  const settings = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      unwrap(
        link.$post({ json: { projectId, action: "settings" } }, accountRequest(userId, signal)),
      ),
    enabled: !!userId,
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });
  const update = useMutation({
    mutationKey: queryKey,
    mutationFn: (action: "enable" | "disable" | "allow" | "deny") =>
      unwrap(link.$post({ json: { projectId, action } }, accountRequest(userId))),
    onSuccess: async (data) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, data);
    },
    onError: () => toast.error(t("sharing.failed")),
  });
  const token = settings.data?.token;
  const url = token
    ? new URL(
        `${ROUTES.SHARED_FLOW.replace(":projectId", projectId)}#${token}`,
        window.location.origin,
      ).href
    : "";
  const toggleLink = async (enabled: boolean) => {
    if (enabled) {
      update.mutate("enable");
      return;
    }
    const accepted = await confirm({
      title: t("sharing.revokeTitle"),
      description: t("sharing.revokeHint"),
      confirmText: t("sharing.revoke"),
      tone: "destructive",
    });
    if (
      !accepted ||
      !live.current ||
      currentUser.current !== userId ||
      !token ||
      client.getQueryData<typeof settings.data>(queryKey)?.token !== token ||
      client.isMutating({ mutationKey: queryKey })
    )
      return;
    update.mutate("disable");
  };
  const busy = updating || update.isPending || settings.isFetching;
  if (settings.isError)
    return (
      <Button variant="secondary" size="sm" onClick={() => settings.refetch()}>
        {t("sharing.retry")}
      </Button>
    );
  if (!settings.data) return <Shimmer role="status">{t("sharing.loading")}</Shimmer>;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span>{t("sharing.enabled")}</span>
        <Switch
          className="data-[state=checked]:bg-foreground"
          aria-label={t("sharing.enabled")}
          checked={!!token}
          disabled={busy}
          onCheckedChange={toggleLink}
        />
      </div>
      {token && (
        <>
          <label htmlFor={copyId} className="flex items-center justify-between gap-3">
            {t("sharing.allow")}
            <Switch
              className="data-[state=checked]:bg-foreground"
              id={copyId}
              aria-label={t("sharing.allow")}
              checked={settings.data.allowCopy}
              disabled={busy}
              onCheckedChange={(on) => update.mutate(on ? "allow" : "deny")}
            />
          </label>
          <div className="flex min-w-0 gap-2">
            <Input
              aria-label={t("sharing.copyLink")}
              className="h-9 min-w-0 bg-muted/40 px-2.5 text-xs text-muted-foreground focus-visible:ring-1 focus-visible:ring-foreground/30 focus-visible:ring-offset-0 md:text-xs"
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              variant="default"
              size="sm"
              disabled={busy}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setCopied(url);
                } catch {
                  toast.error(t("sharing.manual"));
                }
              }}
            >
              {copied === url ? <CheckIcon /> : <LinkSimpleIcon />}
              <span aria-live="polite">
                {t(copied === url ? "sharing.copied" : "sharing.copyLink")}
              </span>
            </Button>
          </div>
        </>
      )}
    </>
  );
}
