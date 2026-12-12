import type {
  AdminAgentConversationSummary,
  HealthIssue,
  HealthOverviewInput,
  HealthReview,
} from "@repo/shared";

// Fingerprints include routing fields and "none" placeholders. Only show diagnostic details.
export function healthIssueCode(fingerprint: string) {
  const [, , tool, code] = fingerprint.split(":");
  return [tool, code].filter((part) => part && part !== "none").join(" · ");
}

// Pin filters to the server's window so a bucket index always describes the same time span.
export function filterHealthRuns(
  current: HealthOverviewInput,
  end: string | undefined,
  patch: Partial<Pick<HealthOverviewInput, "search" | "signal" | "page" | "bucket">>,
): HealthOverviewInput {
  return { ...current, to: current.to ?? end, page: 1, ...patch };
}

export function localReleaseTime(iso: string | null) {
  if (!iso) return "";
  const time = new Date(iso);
  return new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

export function healthRelease(
  issue: Pick<HealthIssue, "deployedAt" | "fixVersion" | "passed">,
  sha: string,
  localTime: string,
  now: number,
) {
  const fixVersion = sha.trim().toLowerCase() || null;
  // Preserve precision and the original UTC offset when only editing the PR or status.
  const instant = localTime === localReleaseTime(issue.deployedAt) ? issue.deployedAt : localTime;
  const timestamp = instant ? Date.parse(instant) : null;
  if (
    (fixVersion === null) !== (timestamp === null) ||
    (fixVersion !== null && !/^[a-f0-9]{7,64}$/.test(fixVersion)) ||
    (timestamp !== null && (!Number.isFinite(timestamp) || timestamp > now))
  )
    return null;
  const deployedAt = timestamp === null ? null : new Date(timestamp).toISOString();
  const canVerify = Boolean(
    fixVersion &&
      issue.passed > 0 &&
      fixVersion === issue.fixVersion &&
      issue.deployedAt &&
      timestamp === Date.parse(issue.deployedAt),
  );
  return { fixVersion, deployedAt, canVerify };
}

export function canLinkHealthPass(
  review: HealthReview,
  issue: Pick<HealthIssue, "id" | "revision" | "fixVersion" | "deployedAt">,
  inputId: string,
  run: Pick<AdminAgentConversationSummary, "id" | "version" | "status" | "createdAt">,
) {
  return (
    review.verdict === "passed" &&
    review.issueId === issue.id &&
    review.revision === issue.revision &&
    review.runId === inputId.trim().toLowerCase() &&
    run.id === review.runId &&
    run.status === "completed" &&
    !!issue.fixVersion &&
    run.version === issue.fixVersion &&
    !!issue.deployedAt &&
    Date.parse(run.createdAt) >= Date.parse(issue.deployedAt)
  );
}
