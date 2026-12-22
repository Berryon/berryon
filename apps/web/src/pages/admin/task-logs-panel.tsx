import { CaretLeft, CaretRight, FilmStrip, MagnifyingGlass } from "@phosphor-icons/react";
import type {
  AdminGenerationTaskListInput,
  AdminGenerationTaskSummary,
  GenerationTaskSource,
  GenerationTaskStatus,
} from "@repo/shared";
import { formatCostUsd } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CdnImage } from "@/components/common/cdn-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { formatCount } from "@/i18n/format";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { TaskLogDetailSheet } from "./task-log-detail-sheet";
import { formatTaskDateTime, getTaskStatusVariant } from "./task-log-format";

const PAGE_SIZE = 20;
const ALL = "all";
const STATUS_OPTIONS: GenerationTaskStatus[] = [
  "awaiting_submission",
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
];
const SOURCE_OPTIONS: GenerationTaskSource[] = ["ui", "agent", "marketing_tool"];

function ResultPreview({ task }: { task: AdminGenerationTaskSummary }) {
  const { t } = useTranslation("admin");
  const first = task.results[0];
  if (!first) return <span className="text-xs text-muted-foreground">—</span>;

  if (first.mediaType === "video") {
    return (
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <FilmStrip className="h-4 w-4" />
        {t("taskLogs.outputCount", { count: task.results.length })}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <CdnImage
        src={first.url}
        alt=""
        className="h-10 w-10 rounded-md border border-border object-cover"
      />
      {task.results.length > 1 ? (
        <span className="text-xs text-muted-foreground">+{task.results.length - 1}</span>
      ) : null}
    </div>
  );
}

function TaskRows({
  tasks,
  isLoading,
  isError,
  onRetry,
  onSelectTask,
  onSelectUser,
  onToggleIp,
  mutatingIp,
}: {
  tasks: AdminGenerationTaskSummary[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onSelectTask: (taskId: string) => void;
  onSelectUser: (email: string) => void;
  onToggleIp: (ipAddress: string, blocked: boolean) => void;
  mutatingIp: string | undefined;
}) {
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  if (isLoading) {
    return (
      <TableRow>
        <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
          {t("taskLogs.loading")}
        </TableCell>
      </TableRow>
    );
  }
  if (isError) {
    return (
      <TableRow>
        <TableCell colSpan={8} className="h-32 text-center">
          <p className="mb-3 text-sm text-destructive">{t("taskLogs.fetchFailed")}</p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {t("taskLogs.retry")}
          </Button>
        </TableCell>
      </TableRow>
    );
  }
  if (!tasks?.length) {
    return (
      <TableRow>
        <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
          {t("taskLogs.empty")}
        </TableCell>
      </TableRow>
    );
  }

  return tasks.map((task) => {
    const providerId =
      task.providerRequestIds[task.providerRequestIds.length - 1] ?? task.providerTaskId;
    const effectiveIp = task.requestIp ?? task.user.latestLoginIp;
    const effectiveIpBlocked = task.requestIp
      ? task.requestIpBlocked
      : task.user.latestLoginIpBlocked;
    return (
      <TableRow key={task.id}>
        <TableCell className="whitespace-nowrap align-top">
          <p className="text-xs">{formatTaskDateTime(task.createdAt, language)}</p>
          {task.deletedAt ? (
            <Badge variant="outline" className="mt-1 px-1.5 py-0 font-normal">
              {t("taskLogs.deleted")}
            </Badge>
          ) : null}
        </TableCell>
        <TableCell className="align-top">
          <div className="max-w-52">
            <button
              type="button"
              className="block max-w-full truncate text-left font-medium hover:underline"
              title={task.user.email}
              onClick={() => onSelectUser(task.user.email)}
            >
              {task.user.email}
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {task.user.banned ? (
                <Badge variant="destructive">{t("taskLogs.banned")}</Badge>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t("taskLogs.joined", {
                date: formatTaskDateTime(task.user.createdAt, language),
              })}
            </p>
            <div className="mt-1 flex items-center gap-1.5">
              <p className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
                {t(task.requestIp ? "taskLogs.requestIp" : "taskLogs.latestLoginIp")}:{" "}
                {effectiveIp ?? "—"}
              </p>
              {effectiveIp ? (
                <Button
                  type="button"
                  variant={effectiveIpBlocked ? "outline" : "destructive"}
                  size="sm"
                  className="h-6 shrink-0 px-2 text-[11px]"
                  disabled={mutatingIp === effectiveIp}
                  onClick={() => onToggleIp(effectiveIp, effectiveIpBlocked)}
                >
                  {t(effectiveIpBlocked ? "taskLogs.ipBlock.unblock" : "taskLogs.ipBlock.block")}
                </Button>
              ) : null}
            </div>
            {task.deviceHash ? (
              <button
                type="button"
                className="mt-1 block max-w-full truncate font-mono text-[11px] text-muted-foreground hover:underline"
                title={task.deviceHash}
                onClick={() => onSelectUser(task.deviceHash!)}
              >
                {t("taskLogs.device")}: {task.deviceHash.slice(0, 12)}
              </button>
            ) : null}
          </div>
        </TableCell>
        <TableCell className="align-top">
          <p className="font-medium">
            {t(`taskLogs.operations.${task.operation}`, { defaultValue: task.operation })}
          </p>
          <p className="mt-1 max-w-44 truncate font-mono text-[11px] text-muted-foreground">
            {task.providerModel}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {t(`taskLogs.sources.${task.source}`)} · {task.provider}
          </p>
        </TableCell>
        <TableCell className="align-top">
          <p className="max-w-56 truncate font-mono text-xs" title={providerId ?? undefined}>
            {providerId ?? "—"}
          </p>
          {task.providerRequestIds.length > 1 ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t("taskLogs.providerIdCount", { count: task.providerRequestIds.length })}
            </p>
          ) : null}
        </TableCell>
        <TableCell className="align-top">
          <p
            className="line-clamp-2 max-w-72 text-sm leading-5 text-muted-foreground"
            title={task.inputPreview ?? undefined}
          >
            {task.inputPreview ?? "—"}
          </p>
        </TableCell>
        <TableCell className="align-top">
          <ResultPreview task={task} />
        </TableCell>
        <TableCell className="whitespace-nowrap text-right align-top font-mono text-xs">
          {formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd)}
        </TableCell>
        <TableCell className="align-top">
          <div className="flex items-center justify-end gap-2">
            <Badge variant={getTaskStatusVariant(task.status)} className="whitespace-nowrap">
              {t(`taskLogs.statuses.${task.status}`)}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => onSelectTask(task.id)}
            >
              {t("taskLogs.view")}
            </Button>
          </div>
        </TableCell>
      </TableRow>
    );
  });
}

export function TaskLogsPanel() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user.id;
  const { t, i18n } = useTranslation("admin");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [searchDraft, setSearchDraft] = useState("");
  const [searchActive, setSearchActive] = useState("");
  const [status, setStatus] = useState<typeof ALL | GenerationTaskStatus>(ALL);
  const [source, setSource] = useState<typeof ALL | GenerationTaskSource>(ALL);
  const [page, setPage] = useState(1);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const listInput: AdminGenerationTaskListInput = {
    page,
    limit: PAGE_SIZE,
    ...(searchActive.trim() ? { search: searchActive.trim() } : {}),
    ...(status === ALL ? {} : { status }),
    ...(source === ALL ? {} : { source }),
  };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: adminQueryKeys.generationTaskList(userId, listInput),
    queryFn: () => unwrap(api.api.admin["generation-tasks"].list.$post({ json: listInput })),
    enabled: Boolean(userId),
  });
  const ipMutation = useMutation({
    mutationFn: async ({ ipAddress, blocked }: { ipAddress: string; blocked: boolean }) => {
      if (blocked) {
        return unwrap(api.api.admin["ip-blocks"].unblock.$post({ json: { ipAddress } }));
      }
      return unwrap(api.api.admin["ip-blocks"].block.$post({ json: { ipAddress } }));
    },
    onSuccess: (_result, { blocked }) => {
      toast.success(t(blocked ? "taskLogs.ipBlock.unblocked" : "taskLogs.ipBlock.blocked"));
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.generationTasksRoot(userId),
      });
    },
    onError: () => toast.error(t("taskLogs.ipBlock.failed")),
  });
  const totalPages = Math.max(1, Math.ceil((data?.pagination.total ?? 0) / PAGE_SIZE));

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchActive(searchDraft);
    setPage(1);
  };
  const resetFilters = () => {
    setSearchDraft("");
    setSearchActive("");
    setStatus(ALL);
    setSource(ALL);
    setPage(1);
  };
  const filterByUser = (email: string) => {
    setSearchDraft(email);
    setSearchActive(email);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-3 lg:grid-cols-[minmax(20rem,1fr)_11rem_11rem_auto]"
        onSubmit={applyFilters}
      >
        <div className="space-y-1.5">
          <Label htmlFor="task-log-search" className="text-xs text-muted-foreground">
            {t("taskLogs.filters.search")}
          </Label>
          <div className="relative">
            <MagnifyingGlass className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Textarea
              id="task-log-search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={t("taskLogs.filters.searchPlaceholder")}
              className="min-h-20 resize-y bg-background pl-9 font-mono text-xs"
            />
          </div>
          <p className="text-[11px] text-muted-foreground">{t("taskLogs.filters.searchHint")}</p>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">{t("taskLogs.filters.status")}</Label>
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value as typeof status);
              setPage(1);
            }}
          >
            <SelectTrigger className="bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("taskLogs.filters.allStatuses")}</SelectItem>
              {STATUS_OPTIONS.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`taskLogs.statuses.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">{t("taskLogs.filters.source")}</Label>
          <Select
            value={source}
            onValueChange={(value) => {
              setSource(value as typeof source);
              setPage(1);
            }}
          >
            <SelectTrigger className="bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("taskLogs.filters.allSources")}</SelectItem>
              {SOURCE_OPTIONS.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`taskLogs.sources.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit" size="sm" className="h-9">
            {t("taskLogs.filters.apply")}
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={resetFilters}>
            {t("taskLogs.filters.reset")}
          </Button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <Table className="min-w-[1450px]">
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>{t("taskLogs.table.created")}</TableHead>
                <TableHead>{t("taskLogs.table.user")}</TableHead>
                <TableHead>{t("taskLogs.table.task")}</TableHead>
                <TableHead>{t("taskLogs.table.providerId")}</TableHead>
                <TableHead>{t("taskLogs.table.input")}</TableHead>
                <TableHead>{t("taskLogs.table.output")}</TableHead>
                <TableHead className="text-right">{t("taskLogs.table.credits")}</TableHead>
                <TableHead className="text-right">{t("taskLogs.table.status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TaskRows
                tasks={data?.tasks}
                isLoading={isLoading}
                isError={isError}
                onRetry={() => void refetch()}
                onSelectTask={setSelectedTaskId}
                onSelectUser={filterByUser}
                onToggleIp={(ipAddress, blocked) => ipMutation.mutate({ ipAddress, blocked })}
                mutatingIp={ipMutation.isPending ? ipMutation.variables?.ipAddress : undefined}
              />
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t("taskLogs.pagination.total", {
            count: formatCount(data?.pagination.total ?? 0, language),
          })}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={page <= 1}
            aria-label={t("taskLogs.pagination.previous")}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            <CaretLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-20 text-center text-sm">
            {t("taskLogs.pagination.page", { page, total: totalPages })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={page >= totalPages}
            aria-label={t("taskLogs.pagination.next")}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            <CaretRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <TaskLogDetailSheet
        taskId={selectedTaskId}
        userId={userId}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />
    </div>
  );
}
