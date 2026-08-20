import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCount, formatDate } from "@/i18n/format";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import {
  CaretLeft,
  CaretRight,
  Gift,
  LockOpen,
  MagnifyingGlass,
  Prohibit,
  SignIn,
  Warning,
} from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { getImpersonationErrorKey } from "./admin-impersonation-error";
import { AdminUserAccessDialog, type AdminUserAccessTarget } from "./admin-user-access-dialog";

type ImpersonationTarget = {
  id: string;
  name: string;
  email: string;
};

export function UsersPanel() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user.id;
  const { t, i18n } = useTranslation(["admin", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [grantUserId, setGrantUserId] = useState("");
  const [grantAmount, setGrantAmount] = useState("");
  const [grantReason, setGrantReason] = useState("");
  const [grantDialogOpen, setGrantDialogOpen] = useState(false);
  const [grantUserName, setGrantUserName] = useState("");
  const [impersonationTarget, setImpersonationTarget] = useState<ImpersonationTarget | null>(null);
  const [accessTarget, setAccessTarget] = useState<AdminUserAccessTarget | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: adminQueryKeys.usersList(userId, { page, search }),
    queryFn: async () => {
      const params: Record<string, string> = { page: String(page), limit: "20" };
      if (search) params.search = search;
      const res = await api.api.admin.users.$get({ query: params });
      const json = await res.json();
      if (!json.success) throw new Error(t("admin:users.fetchFailed"));
      return json.data;
    },
    enabled: Boolean(userId),
  });

  const grantMutation = useMutation({
    mutationFn: async () => {
      const res = await api.api.admin.credits.grant.$post({
        json: {
          userId: grantUserId,
          amount: Number(grantAmount),
          reason: grantReason || t("admin:users.grantDefaultReason"),
        },
      });
      const json = await res.json();
      if (!json.success) throw new Error(t("admin:users.grantFailed"));
      return json.data;
    },
    onSuccess: () => {
      toast.success(t("admin:users.grantSuccess"));
      setGrantDialogOpen(false);
      setGrantUserId("");
      setGrantAmount("");
      setGrantReason("");
      setGrantUserName("");
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.usersRoot(userId) });
    },
  });

  const impersonationMutation = useMutation({
    mutationFn: async (target: ImpersonationTarget) => {
      const result = await authClient.admin.impersonateUser({ userId: target.id });
      if (result.error) {
        throw new Error(t(getImpersonationErrorKey(result.error.code)));
      }
    },
    onSuccess: () => {
      window.location.assign(ROUTES.HOME);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t("admin:users.impersonation.failed"));
    },
  });

  const openGrantDialog = (userId: string, userName: string) => {
    setGrantUserId(userId);
    setGrantUserName(userName);
    setGrantAmount("");
    setGrantReason("");
    setGrantDialogOpen(true);
  };

  const totalPages = data ? Math.ceil(data.pagination.total / data.pagination.limit) : 1;

  return (
    <div className="space-y-6">
      {/* Search */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <MagnifyingGlass className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("admin:users.searchPlaceholder")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-10"
          />
        </div>
      </div>

      {/* Users table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">{t("admin:users.table.name")}</th>
                  <th className="px-4 py-3 text-left font-medium">
                    {t("admin:users.table.email")}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t("admin:users.table.credits")}
                  </th>
                  <th className="px-4 py-3 text-left font-medium">{t("admin:users.table.tier")}</th>
                  <th className="px-4 py-3 text-left font-medium">
                    {t("admin:users.table.joined")}
                  </th>
                  <th className="px-4 py-3 text-right font-medium" />
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      {t("admin:users.loading")}
                    </td>
                  </tr>
                ) : data?.users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      {t("admin:users.empty")}
                    </td>
                  </tr>
                ) : (
                  data?.users.map((u) => (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">
                        <div className="flex items-center gap-2">
                          <span>{u.name}</span>
                          {u.banned && (
                            <Badge variant="destructive">{t("admin:users.access.banned")}</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatCount(u.credits, language)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={u.planTier === "free" ? "outline" : "secondary"}>
                            {u.planTier.toUpperCase()}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {t(`admin:users.plan.status.${u.subscriptionStatus}`)}
                            {u.subscriptionBillingInterval
                              ? ` · ${t(
                                  `admin:users.plan.interval.${u.subscriptionBillingInterval}`,
                                )}`
                              : ""}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatDate(u.createdAt, language)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 text-xs"
                            disabled={u.id === session?.user.id || Boolean(u.banned)}
                            onClick={() =>
                              setImpersonationTarget({
                                id: u.id,
                                name: u.name || u.email,
                                email: u.email,
                              })
                            }
                          >
                            <SignIn className="h-3.5 w-3.5" />
                            {t("admin:users.impersonation.action")}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 text-xs"
                            disabled={u.id === session?.user.id}
                            onClick={() =>
                              setAccessTarget({
                                id: u.id,
                                name: u.name || u.email,
                                email: u.email,
                                banned: Boolean(u.banned),
                              })
                            }
                          >
                            {u.banned ? (
                              <LockOpen className="h-3.5 w-3.5" />
                            ) : (
                              <Prohibit className="h-3.5 w-3.5" />
                            )}
                            {u.banned ? t("admin:users.access.unban") : t("admin:users.access.ban")}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 text-xs"
                            onClick={() => openGrantDialog(u.id, u.name || u.email)}
                          >
                            <Gift className="h-3.5 w-3.5" />
                            {t("admin:users.grant")}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {t("admin:users.totalUsers", {
              count: formatCount(data?.pagination.total ?? 0, language),
            })}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              <CaretLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              <CaretRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Grant Credits Dialog */}
      <Dialog open={grantDialogOpen} onOpenChange={setGrantDialogOpen}>
        <DialogContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              grantMutation.mutate();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("admin:users.grantTitle")}</DialogTitle>
              <DialogDescription>
                {grantUserName
                  ? `${t("admin:users.grantDescription")} — ${grantUserName}`
                  : t("admin:users.grantDescription")}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label>{t("admin:users.amount")}</Label>
                <Input
                  autoFocus
                  type="number"
                  value={grantAmount}
                  onChange={(e) => setGrantAmount(e.target.value)}
                  placeholder={t("admin:users.placeholders.amount")}
                  min={1}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("admin:users.reason")}</Label>
                <Input
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  placeholder={t("admin:users.placeholders.reason")}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGrantDialogOpen(false)}>
                {t("admin:users.cancel", { defaultValue: "Cancel" })}
              </Button>
              <Button type="submit" disabled={!grantAmount || grantMutation.isPending}>
                <Gift className="mr-1 h-4 w-4" />
                {grantMutation.isPending ? t("admin:users.granting") : t("admin:users.grant")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={impersonationTarget !== null}
        onOpenChange={(open) => {
          if (!open && !impersonationMutation.isPending) setImpersonationTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("admin:users.impersonation.title")}</DialogTitle>
            <DialogDescription>
              {t("admin:users.impersonation.description", {
                name: impersonationTarget?.name,
                email: impersonationTarget?.email,
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-foreground">
            <Warning className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <p>{t("admin:users.impersonation.warning")}</p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={impersonationMutation.isPending}
              onClick={() => setImpersonationTarget(null)}
            >
              {t("admin:users.impersonation.cancel")}
            </Button>
            <Button
              type="button"
              disabled={!impersonationTarget || impersonationMutation.isPending}
              onClick={() => {
                if (impersonationTarget) impersonationMutation.mutate(impersonationTarget);
              }}
            >
              <SignIn className="mr-1 h-4 w-4" />
              {impersonationMutation.isPending
                ? t("admin:users.impersonation.pending")
                : t("admin:users.impersonation.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminUserAccessDialog
        target={accessTarget}
        onOpenChange={(open) => {
          if (!open) setAccessTarget(null);
        }}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: adminQueryKeys.usersRoot(userId) });
        }}
      />
    </div>
  );
}
