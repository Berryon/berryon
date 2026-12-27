import { ArrowSquareOut, CopySimple, FilmStrip } from "@phosphor-icons/react";
import type { AdminGenerationTaskDetail } from "@repo/shared";
import { formatCostUsd } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CdnImage } from "@/components/common/cdn-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { formatTaskDateTime, formatTaskDuration, getTaskStatusVariant } from "./task-log-format";

type DetailTask = AdminGenerationTaskDetail["task"];

function CopyButton({ value }: { value: string }) {
  const { t } = useTranslation("admin");
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-7 w-7 shrink-0"
      aria-label={t("taskLogs.detail.copy")}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          toast.success(t("taskLogs.detail.copySuccess"));
        } catch {
          toast.error(t("taskLogs.detail.copyFailed"));
        }
      }}
    >
      <CopySimple className="h-3.5 w-3.5" />
    </Button>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1 border-b border-border/70 py-2 last:border-b-0">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{label}</h3>
      <pre className="max-h-96 overflow-auto rounded-lg border border-border bg-muted/30 p-3 text-xs leading-5">
        {JSON.stringify(value, null, 2)}
      </pre>
    </section>
  );
}

function ProviderIds({ task }: { task: DetailTask }) {
  const { t } = useTranslation("admin");
  const ids = task.providerRequestIds;
  if (!ids.length && !task.providerTaskId) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="space-y-1.5">
      {ids.map((id) => (
        <div key={id} className="flex min-w-0 items-center gap-1">
          <code className="min-w-0 truncate text-xs" title={id}>
            {id}
          </code>
          <CopyButton value={id} />
        </div>
      ))}
      {task.providerTaskId ? (
        <div className="flex min-w-0 items-center gap-1">
          <span className="text-xs text-muted-foreground">{t("taskLogs.detail.legacyId")}</span>
          <code className="min-w-0 truncate text-xs" title={task.providerTaskId}>
            {task.providerTaskId}
          </code>
          <CopyButton value={task.providerTaskId} />
        </div>
      ) : null}
    </div>
  );
}

function OutputGallery({ task }: { task: DetailTask }) {
  const { t } = useTranslation("admin");
  if (!task.results.length) {
    return <p className="text-sm text-muted-foreground">{t("taskLogs.detail.noOutput")}</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {task.results.map((result) => (
        <a
          key={result.mediaId}
          href={result.url}
          target="_blank"
          rel="noreferrer"
          className="group overflow-hidden rounded-lg border border-border bg-muted/20"
        >
          {result.mediaType === "image" ? (
            <CdnImage
              src={result.url}
              alt=""
              className="aspect-square w-full object-cover transition-opacity group-hover:opacity-80"
            />
          ) : (
            <div className="flex aspect-square items-center justify-center">
              <FilmStrip className="h-8 w-8 text-muted-foreground" />
            </div>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-border px-2 py-1.5 text-[11px] text-muted-foreground">
            <span>{result.mediaType}</span>
            <ArrowSquareOut className="h-3.5 w-3.5" />
          </div>
        </a>
      ))}
    </div>
  );
}

function DetailBody({ detail }: { detail: AdminGenerationTaskDetail }) {
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const { task } = detail;
  return (
    <div className="space-y-6">
      <section className="grid gap-x-6 rounded-xl border border-border bg-card px-4 sm:grid-cols-2">
        <dl>
          <Fact label={t("taskLogs.detail.user")}>
            <p>{task.user.name || task.user.email}</p>
            <p className="text-xs text-muted-foreground">{task.user.email}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("taskLogs.joined", {
                date: formatTaskDateTime(task.user.createdAt, language),
              })}
            </p>
          </Fact>
          <Fact label={t("taskLogs.detail.taskId")}>
            <div className="flex min-w-0 items-center gap-1">
              <code className="truncate text-xs" title={task.id}>
                {task.id}
              </code>
              <CopyButton value={task.id} />
            </div>
          </Fact>
          <Fact label={t("taskLogs.requestIp")}>
            {task.requestIp ? (
              <div className="flex items-center gap-1">
                <code className="text-xs">{task.requestIp}</code>
                <CopyButton value={task.requestIp} />
              </div>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Fact>
          <Fact label={t("taskLogs.latestLoginIp")}>
            {task.user.latestLoginIp ? (
              <div className="flex items-center gap-1">
                <code className="text-xs">{task.user.latestLoginIp}</code>
                <CopyButton value={task.user.latestLoginIp} />
              </div>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Fact>
          <Fact label={t("taskLogs.device")}>
            {task.deviceHash ? (
              <div className="flex min-w-0 items-center gap-1">
                <code className="truncate text-xs" title={task.deviceHash}>
                  {task.deviceHash}
                </code>
                <CopyButton value={task.deviceHash} />
              </div>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Fact>
          <Fact label={t("taskLogs.detail.providerIds")}>
            <ProviderIds task={task} />
          </Fact>
          <Fact label={t("taskLogs.detail.provider")}>
            {task.provider} · <span className="font-mono text-xs">{task.providerModel}</span>
          </Fact>
        </dl>
        <dl>
          <Fact label={t("taskLogs.detail.status")}>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={getTaskStatusVariant(task.status)}>
                {t(`taskLogs.statuses.${task.status}`)}
              </Badge>
              {task.deletedAt ? <Badge variant="outline">{t("taskLogs.deleted")}</Badge> : null}
            </div>
          </Fact>
          <Fact label={t("taskLogs.detail.created")}>
            {formatTaskDateTime(task.createdAt, language)}
          </Fact>
          <Fact label={t("taskLogs.detail.duration")}>
            {formatTaskDuration(task.startedAt, task.finishedAt)}
          </Fact>
          <Fact label={t("taskLogs.detail.charge")}>
            {formatCostUsd(task.reservedMicroUsd)} · {task.reservationStatus}
            {task.chargedMicroUsd != null ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("taskLogs.detail.charged", { cost: formatCostUsd(task.chargedMicroUsd) })}
              </p>
            ) : null}
          </Fact>
          <Fact label={t("taskLogs.detail.execution")}>
            <span className="font-mono text-xs">{task.executionEngine}</span>
            {task.executionPhase ? ` · ${task.executionPhase}` : ""}
          </Fact>
        </dl>
      </section>

      {task.errorMessage ? (
        <section className="rounded-lg border border-destructive/40 bg-destructive/5 p-3">
          <h3 className="text-sm font-semibold text-destructive">{t("taskLogs.detail.error")}</h3>
          <p className="mt-1 whitespace-pre-wrap text-xs leading-5">
            {task.errorCode ? `${task.errorCode}: ` : ""}
            {task.errorMessage}
          </p>
        </section>
      ) : null}

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">{t("taskLogs.detail.output")}</h3>
        <OutputGallery task={task} />
      </section>

      {detail.attempts.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t("taskLogs.detail.attempts")}</h3>
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>{t("taskLogs.detail.providerId")}</TableHead>
                  <TableHead>{t("taskLogs.detail.status")}</TableHead>
                  <TableHead>{t("taskLogs.detail.created")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.attempts.map((attempt) => (
                  <TableRow key={attempt.id}>
                    <TableCell>{attempt.number}</TableCell>
                    <TableCell>
                      {attempt.providerRequestId ? (
                        <div className="flex max-w-72 items-center gap-1">
                          <code className="truncate text-xs">{attempt.providerRequestId}</code>
                          <CopyButton value={attempt.providerRequestId} />
                        </div>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="text-xs">{attempt.status}</span>
                      {attempt.errorMessage ? (
                        <p className="mt-1 max-w-64 truncate text-xs text-destructive">
                          {attempt.errorMessage}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatTaskDateTime(attempt.createdAt, language)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      ) : null}

      <JsonBlock label={t("taskLogs.detail.inputJson")} value={task.requestPayload} />
      <JsonBlock label={t("taskLogs.detail.outputJson")} value={task.results} />
    </div>
  );
}

export function TaskLogDetailSheet({
  taskId,
  userId,
  onOpenChange,
}: {
  taskId: string | null;
  userId: string | undefined;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("admin");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: adminQueryKeys.generationTaskDetail(userId, taskId),
    queryFn: () =>
      unwrap(api.api.admin["generation-tasks"].detail.$post({ json: { taskId: taskId! } })),
    enabled: Boolean(userId) && Boolean(taskId),
  });

  let body: ReactNode = null;
  if (isLoading) {
    body = (
      <p className="py-20 text-center text-sm text-muted-foreground">{t("taskLogs.loading")}</p>
    );
  } else if (isError) {
    body = (
      <div className="flex flex-col items-center gap-3 py-20">
        <p className="text-sm text-destructive">{t("taskLogs.detail.fetchFailed")}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
          {t("taskLogs.retry")}
        </Button>
      </div>
    );
  } else if (data) {
    body = <DetailBody detail={data} />;
  }

  return (
    <Sheet open={Boolean(taskId)} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-3xl">
        <SheetHeader className="border-b border-border px-5 py-4 pr-12">
          <SheetTitle>{t("taskLogs.detail.title")}</SheetTitle>
          <SheetDescription>{t("taskLogs.detail.description")}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{body}</div>
      </SheetContent>
    </Sheet>
  );
}
