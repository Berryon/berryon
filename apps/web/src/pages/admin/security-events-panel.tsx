import type { SecurityEventListInput } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { TaskLogDetailSheet } from "./task-log-detail-sheet";
import { formatTaskDateTime } from "./task-log-format";

export function SecurityEventsPanel() {
  const { t, i18n } = useTranslation("admin");
  const { data: session } = useSession();
  const userId = session?.user.id;
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [outcome, setOutcome] = useState("all");
  const [input, setInput] = useState<SecurityEventListInput>({ search: "", page: 1, limit: 30 });
  const [taskId, setTaskId] = useState<string | null>(null);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const query = useQuery({
    queryKey: [...adminQueryKeys.identityRoot(userId), "security-events", input],
    enabled: Boolean(userId),
    queryFn: async () => unwrap(api.api.admin["security-events"].list.$post({ json: input })),
  });
  const data = query.data;
  const eventLabels: Record<string, string> = {
    generation_admitted: t("security.admitted"),
    generation_rejected: t("security.rejectedGeneration"),
    generation_failed: t("security.failedGeneration"),
    generation_retry_admitted: t("security.retryAdmitted"),
    generation_retry_rejected: t("security.retryRejected"),
    generation_verification: t("security.verification"),
    admin_user_banned: t("security.banned"),
    admin_user_unbanned: t("security.unbanned"),
    admin_impersonation_started: t("security.impersonationStarted"),
    admin_impersonation_stopped: t("security.impersonationStopped"),
    generation_child_safety_auto_ban: t("security.childSafetyAutoBan"),
    generation_child_safety_flagged: t("security.childSafetyFlagged"),
    generation_sexual_content_flagged: t("security.sexualContentFlagged"),
  };
  const date = (value: string | null) => (value ? formatTaskDateTime(value, language) : "—");
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("security.description")}</p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setInput({
            search,
            page: 1,
            limit: 30,
            ...(from ? { from: new Date(from).toISOString() } : {}),
            ...(to ? { to: new Date(to).toISOString() } : {}),
            ...(outcome !== "all" ? { outcome: outcome as SecurityEventListInput["outcome"] } : {}),
          });
        }}
      >
        <div className="min-w-56 flex-1 space-y-1">
          <Label htmlFor="security-search">{t("security.search")}</Label>
          <Input
            id="security-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            maxLength={256}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="security-from">{t("security.from")}</Label>
          <Input
            id="security-from"
            type="datetime-local"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            max={to || undefined}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="security-to">{t("security.to")}</Label>
          <Input
            id="security-to"
            type="datetime-local"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            min={from || undefined}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="security-outcome">{t("security.outcome")}</Label>
          <Select value={outcome} onValueChange={setOutcome}>
            <SelectTrigger id="security-outcome">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["all", "allowed", "rejected", "error"].map((key) => (
                <SelectItem key={key} value={key}>
                  {t(`security.${key}` as "security.all")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit">{t("security.apply")}</Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void query.refetch();
          }}
        >
          {t("security.refresh")}
        </Button>
      </form>
      {query.isPending && <p role="status">{t("security.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-destructive">
          {t("security.failed")}
        </p>
      )}
      {data && (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                {["time", "account", "event", "origin", "result"].map((key) => (
                  <TableHead key={key}>{t(`security.${key}` as "security.time")}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.events.map((event) => (
                <TableRow key={event.id} className="[&>td]:align-top">
                  <TableCell className="whitespace-nowrap">{date(event.createdAt)}</TableCell>
                  <TableCell className="max-w-52 break-all">
                    {event.email ?? event.userId ?? t("security.anonymous")}
                  </TableCell>
                  <TableCell>
                    <p>{eventLabels[event.event] ?? event.event}</p>
                    <p className="text-xs text-muted-foreground">{event.model ?? event.path}</p>
                    {event.taskId && (
                      <Button variant="link" size="sm" onClick={() => setTaskId(event.taskId)}>
                        {t("security.task")}
                      </Button>
                    )}
                  </TableCell>
                  <TableCell className="max-w-56 break-all">
                    <p>{event.ip ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(event.ipTrusted ? "security.trusted" : "security.unverified")}
                      {event.country || event.asn !== null
                        ? ` · ${[event.country, event.asn !== null ? `AS${event.asn}` : null]
                            .filter(Boolean)
                            .join(" ")}`
                        : ""}
                    </p>
                    {event.hostingOrVpnAsn ? (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        {t("security.hostingOrVpnAsn")}
                      </p>
                    ) : null}
                    <details>
                      <summary className="cursor-pointer text-xs">{t("security.context")}</summary>
                      <dl className="space-y-1 text-xs">
                        <dt>{t("security.requestId")}</dt>
                        <dd>{event.requestId ?? "—"}</dd>
                        <dt>{t("security.session")}</dt>
                        <dd>{event.sessionHash ?? "—"}</dd>
                        <dt>{t("security.deviceHash")}</dt>
                        <dd>{event.deviceHash ?? "—"}</dd>
                        <dt>{t("security.ipHash")}</dt>
                        <dd>{event.ipHash ?? "—"}</dd>
                        <dt>{t("security.network")}</dt>
                        <dd>
                          {[event.country, event.asn !== null ? `AS${event.asn}` : null]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </dd>
                        <dt>{t("security.userAgent")}</dt>
                        <dd>{event.userAgent ?? "—"}</dd>
                        <dt>{t("security.actor")}</dt>
                        <dd>{event.actorUserId ?? "—"}</dd>
                        <dt>{t("security.verification")}</dt>
                        <dd>{event.verification ?? "—"}</dd>
                        <dt>{t("security.expiry")}</dt>
                        <dd>{date(event.clearanceExpiresAt)}</dd>
                        <dt>{t("security.policy")}</dt>
                        <dd>{event.policyVersion ?? "—"}</dd>
                      </dl>
                    </details>
                  </TableCell>
                  <TableCell>
                    <p>{t(`security.${event.outcome}` as "security.allowed")}</p>
                    <p className="text-xs">{event.reason}</p>
                    {event.taskStatus && (
                      <p className="text-xs">
                        {event.taskStatus} · {date(event.finishedAt)}
                      </p>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {data.events.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5}>{t("security.empty")}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <div className="flex items-center justify-end gap-3">
            <span className="text-sm">{t("security.total", { count: data.pagination.total })}</span>
            <Button
              variant="outline"
              disabled={input.page <= 1}
              onClick={() => setInput({ ...input, page: input.page - 1 })}
            >
              {t("security.previous")}
            </Button>
            <Button
              variant="outline"
              disabled={input.page * input.limit >= data.pagination.total}
              onClick={() => setInput({ ...input, page: input.page + 1 })}
            >
              {t("security.next")}
            </Button>
          </div>
          {input.search && (
            <section className="space-y-2">
              <h3 className="font-medium">{t("security.rewards")}</h3>
              <p className="text-xs text-muted-foreground">{t("security.rewardNote")}</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    {["time", "account", "ipHash", "deviceHash", "result"].map((key) => (
                      <TableHead key={key}>{t(`security.${key}` as "security.time")}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rewards.map((reward) => (
                    <TableRow key={reward.id}>
                      <TableCell>{date(reward.createdAt)}</TableCell>
                      <TableCell>{reward.email ?? reward.userId ?? "—"}</TableCell>
                      <TableCell className="max-w-40 break-all text-xs">{reward.ipHash}</TableCell>
                      <TableCell className="max-w-40 break-all text-xs">
                        {reward.deviceHash ?? "—"}
                      </TableCell>
                      <TableCell>
                        {reward.type} · {reward.status} · {reward.amount}
                        <p className="text-xs">{reward.reason}</p>
                      </TableCell>
                    </TableRow>
                  ))}
                  {data.rewards.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5}>{t("security.empty")}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              {data.rewardsTruncated && <p>{t("security.truncated")}</p>}
            </section>
          )}
        </>
      )}
      <TaskLogDetailSheet
        taskId={taskId}
        userId={userId}
        onOpenChange={(open) => {
          if (!open) setTaskId(null);
        }}
      />
    </div>
  );
}
