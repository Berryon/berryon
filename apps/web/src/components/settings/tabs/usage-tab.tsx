import { StorageCard } from "../storage-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="shrink-0 border-b border-border/70 px-6 py-5">
        <h3 className="text-lg font-semibold">{t("usage.title")}</h3>
        <p className="text-sm text-muted-foreground">
          {data
            ? t("usage.totalRecords", { count: formatCount(data.pagination.total, language) })
            : t("common:status.loading")}
        </p>
      </div>

      {/* Storage usage card */}
      <div className="shrink-0 px-6 pt-5">
        <StorageCard />
      </div>

      {/* Table (scroll area) */}
      <div className="flex-1 min-h-0 overflow-auto px-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="sticky top-0 z-10 w-[140px] bg-background">
                {t("usage.columns.type")}
              </TableHead>
              <TableHead className="sticky top-0 z-10 bg-background">
                {t("usage.columns.project")}
              </TableHead>
              <TableHead className="sticky top-0 z-10 w-[100px] bg-background text-right">
                {t("usage.columns.amount")}
              </TableHead>
              <TableHead className="sticky top-0 z-10 w-[180px] bg-background">
                {t("usage.columns.time")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              SKELETON_KEYS.map((key) => (
                <TableRow key={key}>
                  <TableCell colSpan={4}>
                    <div className="h-5 w-full animate-pulse rounded bg-muted" />
                  </TableCell>
                </TableRow>
              ))
            ) : data?.records.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4}>
                  <div className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
                    <ClockCounterClockwise className="h-10 w-10" />
                    <div>
                      <p className="font-medium text-foreground">{t("usage.emptyTitle")}</p>
                      <p className="text-sm">{t("usage.emptyDescription")}</p>
                    </div>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              data?.records.map((record) => {
                const isPositive = record.amount > 0;
                const recordType = record.type as CreditRecordType;
                const label = t(`usage.recordTypes.${recordType}`, {
                  defaultValue: record.type,
                });
                const projectName = (record as typeof record & { projectName?: string | null })
                  .projectName;

                return (
                  <TableRow key={record.id}>
                    <TableCell>
                      <Badge variant={isPositive ? "default" : "secondary"} className="text-xs">
                        {label}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate text-sm text-muted-foreground">
                      {projectName || "—"}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono text-sm font-medium ${
                        isPositive ? "text-[#22C55E]" : "text-foreground"
                      }`}
                    >
                      {isPositive ? "+" : ""}
                      {record.amount}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDateTime(record.createdAt, language)}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination (fixed at bottom) */}
      {totalPages > 1 && (
        <div className="shrink-0 flex items-center justify-center gap-2 border-t border-border/70 px-6 py-3">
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
    </div>
  );
}
