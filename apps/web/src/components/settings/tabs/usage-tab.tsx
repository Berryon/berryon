import { CaretLeft, CaretRight, ClockCounterClockwise } from "@phosphor-icons/react";
import { formatBalanceUsd, formatCostUsd } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/common/berryon-loader";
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
import { accountRequest, useConfirmedUserId } from "@/lib/auth-client";

/** Balance top-ups and grants are whole cents; per-run charges and refunds show $0.001. */
const BALANCE_ENTRY_TYPES = new Set([
  "signup_bonus",
  "purchase",
  "manual_grant",
  "credit_conversion",
  "referral",
  "daily_grant",
  "daily_expire",
  "subscription_grant",
  "subscription_expire",
]);

function countOf(value: unknown) {
  return Array.isArray(value) ? value.length : 0;
}

function numberOf(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** "4 model calls · 1 web request" from an Agent run's ledger breakdown. */
function describeAgentRun(
  metadata: Record<string, unknown>,
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  const web = (metadata.webRequests ?? {}) as Record<string, unknown>;
  const modelCalls = countOf(metadata.steps) + countOf(metadata.modelCalls);
  const webRequests = numberOf(web.search) + numberOf(web.fetch);
  const parts = [t("usage.agentRunDetails.modelCalls", { count: modelCalls })];
  if (webRequests > 0) parts.push(t("usage.agentRunDetails.webRequests", { count: webRequests }));
  if (metadata.followUp === true) parts.push(t("usage.agentRunDetails.followUp"));
  return parts.join(" · ");
}

const PAGE_SIZE = 15;
const SKELETON_KEYS = ["s1", "s2", "s3", "s4", "s5"];

export function UsageTab() {
  const [page, setPage] = useState(1);
  const { t, i18n } = useTranslation("settings");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  const ownerId = useConfirmedUserId();
  const { data, isPending } = useQuery({
    queryKey: ["balance", "history", ownerId, page],
    enabled: !!ownerId,
    queryFn: async ({ signal }) => {
      const response = await api.api.user.balance.history.$get(
        {
          query: { page: String(page), limit: String(PAGE_SIZE) },
        },
        accountRequest(ownerId, signal),
      );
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

      {/* Table (scroll area) */}
      <div className="flex-1 min-h-0 overflow-auto px-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="sticky top-0 z-10 w-[190px] bg-background">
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
            {isPending ? (
              SKELETON_KEYS.map((key) => (
                <TableRow key={key}>
                  <TableCell colSpan={4}>
                    <Skeleton className="h-5 w-full rounded" />
                  </TableCell>
                </TableRow>
              ))
            ) : data?.entries.length === 0 ? (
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
              data?.entries.map((record) => {
                const isPositive = record.amountMicroUsd > 0;
                const isLegacy = record.source === "legacy_credits";
                const label = t(`usage.recordTypes.${record.type}`, {
                  defaultValue: record.type,
                });
                const projectName = record.projectName;
                const metadata = record.metadata;
                const actualLayerCount =
                  typeof metadata?.actualLayerCount === "number" ? metadata.actualLayerCount : null;
                const chargedMicroUsd =
                  typeof metadata?.chargedMicroUsd === "number" ? metadata.chargedMicroUsd : null;
                const refundReason =
                  typeof metadata?.refundReason === "string" ? metadata.refundReason : null;
                let detail: string | null = null;
                if (record.type === "agent_run" && metadata) {
                  detail = describeAgentRun(metadata, t);
                } else if (isLegacy) {
                  detail = t("usage.legacyCredits");
                } else if (record.type === "decompose") {
                  detail = t("usage.decomposeDetails.reserved");
                } else if (record.type === "decompose_refund") {
                  if (refundReason === "task_failed") {
                    detail = t("usage.decomposeDetails.failed");
                  } else {
                    detail =
                      actualLayerCount === null || chargedMicroUsd === null
                        ? t("usage.decomposeDetails.returnedFallback")
                        : t("usage.decomposeDetails.returned", {
                            charged: formatCostUsd(chargedMicroUsd),
                            count: actualLayerCount,
                            refunded: formatCostUsd(record.amountMicroUsd),
                          });
                  }
                }

                return (
                  <TableRow key={record.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <Badge variant={isPositive ? "default" : "secondary"} className="text-xs">
                          {label}
                        </Badge>
                        {detail && (
                          <p className="max-w-[220px] text-xs leading-4 text-muted-foreground">
                            {detail}
                          </p>
                        )}
                      </div>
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
                      {BALANCE_ENTRY_TYPES.has(record.type)
                        ? formatBalanceUsd(record.amountMicroUsd)
                        : formatCostUsd(record.amountMicroUsd)}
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
