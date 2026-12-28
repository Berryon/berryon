import { ShareNetworkIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { quietApi, unwrap } from "@/lib/api";
import { accountRequest, useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";

export function FlowShareDialog({ projectId }: { projectId: string }) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-10 rounded-full px-3" aria-label={t("sharing.share")}>
          <ShareNetworkIcon />
          <span className="hidden lg:inline">{t("sharing.share")}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md" closeLabel={t("sharing.close")}>
        <DialogTitle>{t("sharing.title")}</DialogTitle>
        <DialogDescription>{t("sharing.hint")}</DialogDescription>
        {open && <ShareSettings projectId={projectId} />}
      </DialogContent>
    </Dialog>
  );
}

function ShareSettings({ projectId }: { projectId: string }) {
  const { t } = useTranslation("nodeFlow");
  const { data: session } = useSession();
  const userId = session?.user.id;
  const enabledId = useId();
  const copyId = useId();
  const client = useQueryClient();
  const queryKey = ["flow-sharing", projectId, userId];
  const link = quietApi.api["project-review"].flow.link;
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
  const busy = update.isPending || settings.isFetching;
  if (settings.isError)
    return <Button onClick={() => settings.refetch()}>{t("sharing.retry")}</Button>;
  if (!settings.data) return <p>{t("sharing.loading")}</p>;
  return (
    <>
      <label htmlFor={enabledId} className="flex items-center justify-between gap-3 text-sm">
        {t("sharing.enabled")}
        <Switch
          id={enabledId}
          aria-label={t("sharing.enabled")}
          checked={!!token}
          disabled={busy}
          onCheckedChange={(on) => update.mutate(on ? "enable" : "disable")}
        />
      </label>
      {token && (
        <>
          <label htmlFor={copyId} className="flex items-center justify-between gap-3 text-sm">
            {t("sharing.allow")}
            <Switch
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
              className="min-w-0"
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              disabled={busy}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  toast.success(t("sharing.copied"));
                } catch {
                  toast.error(t("sharing.manual"));
                }
              }}
            >
              {t("sharing.copyLink")}
            </Button>
          </div>
        </>
      )}
    </>
  );
}
