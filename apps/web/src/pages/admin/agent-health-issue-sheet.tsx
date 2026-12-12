import { ArrowSquareOut, CaretRight, CheckCircle } from "@phosphor-icons/react";
import {
  type HealthIssue,
  type HealthReview,
  type HealthRun,
  type HealthStatus,
  type HealthUpdate,
  healthReviewSchema,
} from "@repo/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api, unwrap } from "@/lib/api";
import {
  canLinkHealthPass,
  healthIssueCode,
  healthRelease,
  localReleaseTime,
} from "./agent-health-input";
import {
  HealthPager,
  HealthReadState,
  HealthWriteError,
  Picker,
  useHealthLabels,
} from "./agent-health-ui";

import { AgentRunDetailSheet } from "./agent-run-detail-sheet";

type IssueProps = {
  userId: string;
  issueId: string;
  onClose: () => void;
  onRun: (run: HealthRun, passed: boolean) => void;
};

function IssueEditor({
  issue,
  busy,
  onEdit,
  save,
}: {
  issue: HealthIssue;
  busy: boolean;
  onEdit: (dirty: boolean) => void;
  save: (data: HealthUpdate) => void;
}) {
  const { t, states } = useHealthLabels();
  const [status, setStatus] = useState(issue.status);
  const [pr, setPr] = useState(String(issue.pr ?? ""));
  const [sha, setSha] = useState(issue.fixVersion ?? "");
  const [time, setTime] = useState(localReleaseTime(issue.deployedAt));
  const release = healthRelease(issue, sha, time, Date.now());
  const valid = release && (status !== "verified" || release.canVerify);
  const dirty =
    status !== issue.status ||
    pr !== String(issue.pr ?? "") ||
    sha !== (issue.fixVersion ?? "") ||
    time !== localReleaseTime(issue.deployedAt);
  useEffect(() => onEdit(dirty), [dirty, onEdit]);
  return (
    <form
      className="space-y-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (!release || !valid || !dirty || busy) return;
        save({
          issueId: issue.id,
          revision: issue.revision,
          status,
          pr: pr ? Number(pr) : null,
          fixVersion: release.fixVersion,
          deployedAt: release.deployedAt,
        });
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">{t("agentHealth.state")}</h3>
        <Picker
          label={t("agentHealth.state")}
          value={status}
          options={states}
          disabled={!release?.canVerify ? "verified" : undefined}
          onChange={(value) => setStatus(value as HealthStatus)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
        <label htmlFor="health-pr" className="space-y-1 text-xs text-muted-foreground">
          {t("agentHealth.pr")}
          <Input
            id="health-pr"
            type="number"
            min={1}
            max={2147483647}
            step={1}
            value={pr}
            onChange={(event) => setPr(event.target.value)}
            className="text-foreground"
          />
        </label>
        <label htmlFor="health-deployed" className="space-y-1 text-xs text-muted-foreground">
          {t("agentHealth.deployed")}
          <Input
            id="health-deployed"
            type="datetime-local"
            step="1"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className="text-foreground"
          />
        </label>
      </div>
      <label htmlFor="health-version" className="block space-y-1 text-xs text-muted-foreground">
        {t("agentHealth.version")}
        <Input
          id="health-version"
          type="text"
          autoCapitalize="none"
          spellCheck={false}
          value={sha}
          onChange={(event) => setSha(event.target.value)}
          className="font-mono text-xs text-foreground"
        />
      </label>
      {!valid && (
        <p role="alert" className="text-xs text-destructive">
          {t(!release ? "agentHealth.badRelease" : "agentHealth.noChecks")}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {issue.pr && (
          <a
            target="_blank"
            rel="noreferrer"
            className="mr-auto inline-flex items-center gap-1 underline underline-offset-4"
            href={`https://github.com/Berryon/berryon/pull/${issue.pr}`}
          >
            PR #{issue.pr}
            <ArrowSquareOut />
          </a>
        )}
        {dirty && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              setStatus(issue.status);
              setPr(String(issue.pr ?? ""));
              setSha(issue.fixVersion ?? "");
              setTime(localReleaseTime(issue.deployedAt));
            }}
          >
            {t("agentConversations.filters.reset")}
          </Button>
        )}
        <Button size="sm" type="submit" disabled={busy || !dirty || !valid}>
          {t("agentHealth.save")}
        </Button>
      </div>
    </form>
  );
}

function PassConfirmation({ busy, onConfirm }: { busy: boolean; onConfirm: () => void }) {
  const { t } = useTranslation("admin");
  const [confirmed, setConfirmed] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          disabled={busy}
        />
        {t("agentHealth.sameScenario")}
      </label>
      <Button size="sm" disabled={busy || !confirmed} type="button" onClick={onConfirm}>
        {t("agentHealth.link")}
      </Button>
    </div>
  );
}

export function HealthIssueSheet({ userId, issueId, onClose, onRun }: IssueProps) {
  const { t, stamp, evidence } = useHealthLabels();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(false);
  const [passId, setPassId] = useState("");
  const [inspection, setInspection] = useState<HealthReview>();
  const client = useQueryClient();
  const input = { issueId, page };
  const query = useQuery({
    queryKey: adminQueryKeys.agentHealthIssue(userId, input),
    queryFn: () => unwrap(api.api.admin["agent-health"].issue.$post({ json: input })),
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  });
  const data = query.isError ? undefined : query.data;
  const issue = data?.issue;
  const code = issue && healthIssueCode(issue.fingerprint);
  const write = useMutation({
    mutationFn: (json: HealthUpdate | HealthReview) =>
      "status" in json
        ? unwrap(api.api.admin["agent-health"].update.$post({ json }))
        : unwrap(api.api.admin["agent-health"].review.$post({ json })),
    onSuccess: async (_, json) => {
      if ("verdict" in json && json.verdict === "passed") {
        setPassId("");
        setInspection(undefined);
      }
      toast.success(t("agentHealth.saved"));
      await client.invalidateQueries({ queryKey: adminQueryKeys.agentHealthRoot(userId) });
    },
  });
  const busy = write.isPending || query.isFetching;
  const reviewDisabled = busy || editing;
  const reload = () => {
    setInspection(undefined);
    write.reset();
    void query.refetch();
  };
  const pass = healthReviewSchema.safeParse({
    issueId,
    revision: issue?.revision,
    runId: passId.trim().toLowerCase(),
    verdict: "passed",
  });
  const errors = <HealthWriteError error={write.error} reload={reload} />;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="w-full space-y-6 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="pr-5 text-left">
          <div className="text-xs text-muted-foreground">{t("agentHealth.issues")}</div>
          <SheetTitle>
            {issue ? t(`agentHealth.signals.${issue.signal}`) : t("agentHealth.issues")}
          </SheetTitle>
          <SheetDescription className={code ? "break-all font-mono text-xs" : "sr-only"}>
            {code || t("agentHealth.issues")}
          </SheetDescription>
          {issue?.signal === "repeat" && (
            <p className="text-xs text-muted-foreground">{t("agentHealth.repeatHint")}</p>
          )}
        </SheetHeader>
        {!data || !issue ? (
          <HealthReadState retry={query.isError ? reload : undefined} />
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-4 border-y py-5 text-sm">
              {Object.entries({
                [t("agentHealth.first")]: stamp(issue.first),
                [t("agentHealth.latest")]: stamp(issue.latest),
                [t("agentHealth.hits")]: issue.count,
                [t("agentHealth.users")]: issue.users,
              }).map(([label, value]) => (
                <div key={label}>
                  <dt className="mb-1.5 text-xs text-muted-foreground">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <IssueEditor
              key={issue.revision}
              issue={issue}
              busy={busy}
              onEdit={setEditing}
              save={write.mutate}
            />
            {editing && (
              <p role="status" className="text-xs text-muted-foreground">
                {t("agentHealth.unsaved")}
              </p>
            )}
            {write.variables && "status" in write.variables && errors}
            <section className="space-y-2 rounded-lg bg-muted p-3 text-sm leading-6 text-muted-foreground">
              {issue.fixVersion && issue.deployedAt ? (
                <>
                  <p>
                    {issue.passed
                      ? t("agentHealth.passed", { count: issue.passed })
                      : t("agentHealth.noChecks")}
                  </p>
                  {data.checks.map((run) => (
                    <div key={run.id}>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onRun(run, true)}
                          className="flex w-full items-center gap-2 text-left text-xs text-foreground hover:underline"
                        >
                          <CheckCircle className="size-4" />
                          {t("agentHealth.check")} · {stamp(run.createdAt)}
                          <CaretRight className="ml-auto" />
                        </button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={reviewDisabled}
                          onClick={() =>
                            write.mutate({
                              issueId,
                              revision: issue.revision,
                              runId: run.id,
                              verdict: "excluded",
                            })
                          }
                        >
                          {t("agentHealth.revoke")}
                        </Button>
                      </div>
                      {write.variables &&
                        "runId" in write.variables &&
                        write.variables.runId === run.id &&
                        write.variables.verdict === "excluded" &&
                        errors}
                    </div>
                  ))}
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (pass.success && !reviewDisabled) {
                        write.reset();
                        setInspection(pass.data);
                      }
                    }}
                  >
                    <label htmlFor="health-pass-id" className="text-xs">
                      {t("agentHealth.passId")}
                    </label>
                    <div className="flex gap-2">
                      <Input
                        id="health-pass-id"
                        required
                        type="text"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={passId}
                        onChange={(event) => setPassId(event.target.value)}
                        className="min-w-0 bg-background text-foreground"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={reviewDisabled || !pass.success}
                        type="submit"
                      >
                        {t("agentHealth.inspect")}
                      </Button>
                    </div>
                    {passId && !pass.success && (
                      <p className="text-xs text-destructive">{t("agentHealth.badPass")}</p>
                    )}
                  </form>
                  {inspection && (
                    <AgentRunDetailSheet
                      key={inspection.runId}
                      userId={userId}
                      runId={inspection.runId}
                      onOpenChange={(open) => {
                        if (!open) setInspection(undefined);
                      }}
                      review={(run) => (
                        <div className="mx-5 my-3 space-y-2 rounded-lg bg-muted p-3 text-sm">
                          <p className="font-medium">
                            {t(`agentHealth.signals.${issue.signal}`)}
                            {code && (
                              <span className="ml-2 break-all font-mono text-xs">{code}</span>
                            )}
                          </p>
                          {canLinkHealthPass(inspection, issue, passId, run) ? (
                            <PassConfirmation
                              busy={reviewDisabled}
                              onConfirm={() => write.mutate(inspection)}
                            />
                          ) : (
                            <p role="alert" className="text-destructive">
                              {t("agentHealth.badPass")}
                            </p>
                          )}
                          {errors}
                        </div>
                      )}
                    />
                  )}
                  {!inspection &&
                    write.variables &&
                    "verdict" in write.variables &&
                    write.variables.verdict === "passed" &&
                    errors}
                </>
              ) : (
                <p>{t("agentHealth.pendingHint")}</p>
              )}
            </section>
            <section>
              <h3 className="mb-2 text-sm font-medium">
                {t("agentHealth.samples")} · {data.matches}
              </h3>
              {query.isPlaceholderData ? (
                <HealthReadState />
              ) : (
                <div className="divide-y">
                  {data.samples.map((run) => {
                    const hit = run.hits.find((h) => h.issueId === issue.id);
                    const review = (verdict: "confirmed" | "excluded") =>
                      write.mutate({ issueId, revision: issue.revision, runId: run.id, verdict });
                    return (
                      <div key={run.id} className="space-y-1 py-3">
                        <button
                          type="button"
                          onClick={() => onRun(run, false)}
                          className="flex w-full items-center gap-2 text-left text-sm hover:bg-muted/50 sm:gap-3"
                        >
                          <div className="min-w-0 flex-1 wrap-anywhere">
                            {run.prompt || t("agentConversations.noPrompt")}
                            <div className="mt-1 break-all text-xs text-muted-foreground">
                              {hit && evidence(hit)}
                            </div>
                          </div>
                          <time className="shrink-0 text-xs tabular-nums text-muted-foreground">
                            {stamp(run.createdAt)}
                          </time>
                          <CaretRight />
                        </button>
                        <div className="flex justify-end gap-2">
                          {hit?.verdict === "candidate" && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={reviewDisabled}
                              onClick={() => review("confirmed")}
                            >
                              {t("agentHealth.confirm")}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={reviewDisabled}
                            onClick={() => review("excluded")}
                          >
                            {t("agentHealth.exclude")}
                          </Button>
                        </div>
                        {write.variables &&
                          "runId" in write.variables &&
                          write.variables.runId === run.id &&
                          write.variables.verdict !== "passed" &&
                          errors}
                      </div>
                    );
                  })}
                </div>
              )}
              <HealthPager page={page} matches={data.matches} onChange={setPage} />
            </section>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
