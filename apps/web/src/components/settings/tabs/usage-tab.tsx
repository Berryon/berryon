import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCount, formatDateTime } from "@/i18n/format";
import { api } from "@/lib/api";
import { CaretLeft, CaretRight, ClockCounterClockwise } from "@phosphor-icons/react";
import type { CreditRecordType } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

const PAGE_SIZE = 15;
const SKELETON_KEYS = ["s1", "s2", "s3", "s4", "s5"];

export function UsageTab() {
  const [page, setPage] = useState(1);
  const { t, i18n } = useTranslation("settings");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  const { data, isLoading } = useQuery({
    queryKey: ["credits", "history", page],
    queryFn: async () => {
      const response = await api.api.user.credits.history.$get({
        query: { page: String(page), limit: String(PAGE_SIZE) },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("usage.fetchFailed"));
      }
      return json.data;
    },
  });

  const totalPages = data ? Math.ceil(data.pagination.total / PAGE_SIZE) : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">{t("usage.title")}</h3>
          <p className="text-sm text-muted-foreground">
            {data
              ? t("usage.totalRecords", { count: formatCount(data.pagination.total, language) })
              : t("common:status.loading")}
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {SKELETON_KEYS.map((key) => (
            <Card
              key={key}
              className="rounded-none border-x-0 border-y border-border/70 bg-transparent"
            >
              <CardContent className="py-4">
                <div className="h-5 w-full animate-pulse rounded bg-muted" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : data?.records.length === 0 ? (
        <Card className="rounded-none border-x-0 border-y border-border/70 bg-transparent">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <ClockCounterClockwise className="h-10 w-10 text-muted-foreground" />
            <div>
              <p className="font-medium">{t("usage.emptyTitle")}</p>
              <p className="text-sm text-muted-foreground">{t("usage.emptyDescription")}</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-2">
            {data?.records.map((record) => {
              const isPositive = record.amount > 0;
              const recordType = record.type as CreditRecordType;
              const label = t(`usage.recordTypes.${recordType}`, { defaultValue: record.type });

              const projectName = (record as typeof record & { projectName?: string | null })
                .projectName;

              return (
                <Card
                  key={record.id}
                  className="rounded-none border-x-0 border-y border-border/70 bg-transparent"
                >
                  <CardContent className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                      <Badge variant={isPositive ? "default" : "secondary"} className="text-xs">
                        {label}
                      </Badge>
                      {projectName && (
                        <span className="max-w-[160px] truncate text-xs text-muted-foreground">
                          {t("usage.project")}: {projectName}
                        </span>
                      )}
                      <span className="text-sm text-muted-foreground">
                        {formatDateTime(record.createdAt, language)}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-sm font-medium ${
                        isPositive ? "text-[#22C55E]" : "text-foreground"
                      }`}
                    >
                      {isPositive ? "+" : ""}
                      {record.amount}
                    </span>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <CaretLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm text-muted-foreground">
                {t("usage.pagination", { page, totalPages })}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <CaretRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
