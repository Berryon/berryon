import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCount, formatDate, formatDateTime } from "@/i18n/format";
import { api } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import {
  CaretLeft,
  CaretRight,
  Chat,
  Gift,
  MagnifyingGlass,
  SealCheck,
  ShieldCheck,
  Users,
} from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";

// ── Admin check hook ────────────────────────────────────────────────────

function useAdminCheck() {
  return useQuery({
    queryKey: ["admin", "check"],
    queryFn: async () => {
      const res = await api.api.admin.check.$get();
      const json = await res.json();
      if (!json.success) return { isAdmin: false };
      return json.data;
    },
    retry: false,
  });
}

// ── Users tab ───────────────────────────────────────────────────────────

function UsersPanel() {
  const queryClient = useQueryClient();
  const { t, i18n } = useTranslation(["admin", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [grantUserId, setGrantUserId] = useState("");
  const [grantAmount, setGrantAmount] = useState("");
  const [grantReason, setGrantReason] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "users", page, search],
    queryFn: async () => {
      const params: Record<string, string> = {
        page: String(page),
        limit: "20",
      };
      if (search) params.search = search;
      const res = await api.api.admin.users.$get({ query: params });
      const json = await res.json();
      if (!json.success) throw new Error(t("admin:users.fetchFailed"));
      return json.data;
    },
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
      setGrantUserId("");
      setGrantAmount("");
      setGrantReason("");
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });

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
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                      {t("admin:users.loading")}
                    </td>
                  </tr>
                ) : data?.users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                      {t("admin:users.empty")}
                    </td>
                  </tr>
                ) : (
                  data?.users.map((u) => (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">{u.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatCount(u.credits, language)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">
                          {t(`public:pricingPage.planNames.${u.subscriptionTier}`, {
                            defaultValue: u.subscriptionTier,
                          })}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatDate(u.createdAt, language)}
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

      {/* Grant Credits */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5" />
            <CardTitle className="text-lg">{t("admin:users.grantTitle")}</CardTitle>
          </div>
          <CardDescription>{t("admin:users.grantDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-2">
              <Label>{t("admin:users.userId")}</Label>
              <Input
                value={grantUserId}
                onChange={(e) => setGrantUserId(e.target.value)}
                placeholder={t("admin:users.placeholders.userId")}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("admin:users.amount")}</Label>
              <Input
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
            <div className="flex items-end">
              <Button
                onClick={() => grantMutation.mutate()}
                disabled={!grantUserId || !grantAmount || grantMutation.isPending}
              >
                {grantMutation.isPending ? t("admin:users.granting") : t("admin:users.grant")}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Feedback tab ────────────────────────────────────────────────────────

const STATUS_OPTIONS = ["open", "in_progress", "resolved", "closed"] as const;
const STATUS_COLORS: Record<string, string> = {
  open: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
  in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  resolved: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  closed: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200",
};

function FeedbackPanel() {
  const queryClient = useQueryClient();
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "feedback", page, statusFilter],
    queryFn: async () => {
      const params: Record<string, string> = {
        page: String(page),
        limit: "20",
      };
      if (statusFilter) params.status = statusFilter;
      const res = await api.api.admin.feedback.$get({ query: params });
      const json = await res.json();
      if (!json.success) throw new Error(t("feedback.fetchFailed"));
      return json.data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await api.api.admin.feedback[":id"].$patch({
        param: { id },
        json: { status },
      });
      const json = await res.json();
      if (!json.success) throw new Error(t("feedback.updateFailed"));
      return json.data;
    },
    onSuccess: () => {
      toast.success(t("feedback.updateSuccess"));
      queryClient.invalidateQueries({ queryKey: ["admin", "feedback"] });
    },
  });

  const totalPages = data ? Math.ceil(data.pagination.total / data.pagination.limit) : 1;

  return (
    <div className="space-y-4">
      {/* Status filter */}
      <div className="flex items-center gap-2">
        <Button
          variant={statusFilter === undefined ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setStatusFilter(undefined);
            setPage(1);
          }}
        >
          {t("feedback.filters.all")}
        </Button>
        {STATUS_OPTIONS.map((s) => (
          <Button
            key={s}
            variant={statusFilter === s ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setStatusFilter(s);
              setPage(1);
            }}
          >
            {t(`feedback.filters.${s}`)}
          </Button>
        ))}
      </div>

      {/* Feedback list */}
      {isLoading ? (
        <div className="py-8 text-center text-muted-foreground">{t("feedback.loading")}</div>
      ) : data?.records.length === 0 ? (
        <div className="py-8 text-center text-muted-foreground">{t("feedback.empty")}</div>
      ) : (
        <div className="space-y-3">
          {data?.records.map((fb) => (
            <Card key={fb.id}>
              <CardContent className="flex items-start gap-4 pt-4">
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium capitalize">
                      {fb.type}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-xs font-medium capitalize ${STATUS_COLORS[fb.status] || ""}`}
                    >
                      {t(`feedback.filters.${fb.status}`, { defaultValue: fb.status })}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(fb.createdAt, language)}
                    </span>
                  </div>
                  <p className="text-sm">{fb.message}</p>
                  {fb.adminNotes && (
                    <p className="text-xs text-muted-foreground">
                      {t("feedback.adminNotes", { notes: fb.adminNotes })}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {STATUS_OPTIONS.filter((s) => s !== fb.status).map((s) => (
                    <Button
                      key={s}
                      variant="ghost"
                      size="sm"
                      className="text-xs"
                      onClick={() => updateMutation.mutate({ id: fb.id, status: s })}
                      disabled={updateMutation.isPending}
                    >
                      {s === "resolved" ? <SealCheck className="mr-1 h-3 w-3" /> : null}
                      {t(`feedback.filters.${s}`)}
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {t("feedback.total", {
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
    </div>
  );
}

// ── Main Admin Page ─────────────────────────────────────────────────────

export function AdminPage() {
  const { data, isLoading } = useAdminCheck();
  const { t } = useTranslation("admin");

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-muted-foreground">{t("page.checkingAccess")}</div>
      </div>
    );
  }

  if (!data?.isAdmin) {
    return <Navigate to={ROUTES.HOME} replace />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7" />
        <div>
          <h1 className="text-3xl font-bold">{t("page.title")}</h1>
          <p className="text-muted-foreground">{t("page.description")}</p>
        </div>
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users" className="gap-2">
            <Users className="h-4 w-4" />
            {t("page.tabs.users")}
          </TabsTrigger>
          <TabsTrigger value="feedback" className="gap-2">
            <Chat className="h-4 w-4" />
            {t("page.tabs.feedback")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-6">
          <UsersPanel />
        </TabsContent>

        <TabsContent value="feedback" className="mt-6">
          <FeedbackPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
