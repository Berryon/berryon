import { CaretLeft, CaretRight, SealCheck } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCount, formatDateTime } from "@/i18n/format";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

const STATUS_OPTIONS = ["open", "in_progress", "resolved", "closed"] as const;
const STATUS_COLORS: Record<string, string> = {
  open: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
  in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  resolved: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  closed: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200",
};

export function FeedbackPanel() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user.id;
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);

  const { data, isLoading } = useQuery({
    queryKey: adminQueryKeys.feedbackList(userId, { page, status: statusFilter }),
    queryFn: async () => {
      const params: Record<string, string> = { page: String(page), limit: "20" };
      if (statusFilter) params.status = statusFilter;
      const res = await api.api.admin.feedback.$get({ query: params });
      const json = await res.json();
      if (!json.success) throw new Error(t("feedback.fetchFailed"));
      return json.data;
    },
    enabled: Boolean(userId),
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
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.feedbackRoot(userId) });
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
                  <div className="text-xs">
                    <span className="font-medium">{fb.user.name}</span>
                    <span className="ml-2 text-muted-foreground">{fb.user.email}</span>
                    <p className="break-all text-muted-foreground">
                      {t("feedback.userId", { id: fb.userId })}
                    </p>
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
