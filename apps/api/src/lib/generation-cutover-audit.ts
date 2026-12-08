export const GENERATION_CUTOVER_AUDIT_MODES = ["canary", "deletion"] as const;
export type GenerationCutoverAuditMode = (typeof GENERATION_CUTOVER_AUDIT_MODES)[number];

export type GenerationCutoverCounts = {
  workflowTasks: number;
  legacyTasks: number;
  activeLegacyTasks: number;
  pendingOutbox: number;
  stalePendingOutbox: number;
  deadOutbox: number;
  unsettledTerminalTasks: number;
  submissionUnknownAttempts: number;
  overdueAttempts: number;
  expiredLaneLeases: number;
  inconsistentWorkflowPhases: number;
  workflowTasksMissingOutbox: number;
  succeededTasksMissingResults: number;
  missingResultAssets: number;
  duplicateResultAssets: number;
  duplicateProviderRequestIds: number;
  duplicateChargeEffects: number;
  activePaymentNotifications: number;
  failedPaymentNotifications: number;
};

export type GenerationCutoverSnapshot = {
  generatedAt: string;
  windowStart: string;
  windowHours: number;
  counts: GenerationCutoverCounts;
  observedCapabilityKeys: string[];
};

export type GenerationCutoverAuditOptions = {
  mode: GenerationCutoverAuditMode;
  minWorkflowTasks: number;
  requiredCapabilityKeys: readonly string[];
};

export type GenerationCutoverBlocker = {
  code: string;
  count: number;
  message: string;
};

export type GenerationCutoverAuditResult = {
  mode: GenerationCutoverAuditMode;
  automatedChecksPassed: boolean;
  blockers: GenerationCutoverBlocker[];
  missingCapabilityKeys: string[];
  manualEvidenceRequired: string[];
};

type CountRule = {
  field: keyof GenerationCutoverCounts;
  code: string;
  message: string;
};

const COMMON_ZERO_RULES: CountRule[] = [
  {
    field: "stalePendingOutbox",
    code: "STALE_PENDING_OUTBOX",
    message: "Generation dispatch outbox rows have remained pending past the recovery threshold.",
  },
  {
    field: "deadOutbox",
    code: "DEAD_OUTBOX",
    message: "Generation dispatch outbox contains dead rows.",
  },
  {
    field: "unsettledTerminalTasks",
    code: "UNSETTLED_TERMINAL_TASKS",
    message: "Terminal generation tasks still hold a balance reservation.",
  },
  {
    field: "submissionUnknownAttempts",
    code: "SUBMISSION_UNKNOWN_ATTEMPTS",
    message: "Provider submissions remain ambiguous and require reconciliation.",
  },
  {
    field: "overdueAttempts",
    code: "OVERDUE_ATTEMPTS",
    message: "Active provider attempts are past their provider deadline.",
  },
  {
    field: "expiredLaneLeases",
    code: "EXPIRED_LANE_LEASES",
    message: "Expired provider lane leases have not been released.",
  },
  {
    field: "inconsistentWorkflowPhases",
    code: "INCONSISTENT_WORKFLOW_PHASES",
    message: "Workflow task status and execution phase disagree.",
  },
  {
    field: "workflowTasksMissingOutbox",
    code: "WORKFLOW_TASKS_MISSING_OUTBOX",
    message: "Workflow tasks exist without a recoverable dispatch outbox row.",
  },
  {
    field: "succeededTasksMissingResults",
    code: "SUCCEEDED_TASKS_MISSING_RESULTS",
    message: "Succeeded Workflow tasks have no durable result records.",
  },
  {
    field: "missingResultAssets",
    code: "MISSING_RESULT_ASSETS",
    message: "Task result records reference missing media assets.",
  },
  {
    field: "duplicateResultAssets",
    code: "DUPLICATE_RESULT_ASSETS",
    message: "A task result contains the same media asset more than once.",
  },
  {
    field: "duplicateProviderRequestIds",
    code: "DUPLICATE_PROVIDER_REQUEST_IDS",
    message: "A provider request identity is attached to multiple attempts.",
  },
  {
    field: "duplicateChargeEffects",
    code: "DUPLICATE_CHARGE_EFFECTS",
    message: "A generation task has duplicate charge or refund ledger entries.",
  },
];

const CANARY_MANUAL_EVIDENCE = [
  "Cloudflare Workflow history for dispatch, wait/resume, and replay/redeploy recovery",
  "R2 object existence and media Container logs for the paid smoke task",
  "provider cost and latency comparison against the recorded legacy baseline",
  "operator confirmation that secrets, bindings, and payment-notification ownership match the runbook",
];

const DELETION_MANUAL_EVIDENCE = [
  ...CANARY_MANUAL_EVIDENCE,
  "deployment history proving Workflow was the default for the entire seven-day window",
  "configuration evidence that both legacy pollers remained disabled during the rollback window",
  "operator sign-off for any intentionally retained failed payment notification",
];

export function evaluateGenerationCutover(
  snapshot: GenerationCutoverSnapshot,
  options: GenerationCutoverAuditOptions,
): GenerationCutoverAuditResult {
  const blockers: GenerationCutoverBlocker[] = [];
  for (const rule of COMMON_ZERO_RULES) {
    const count = snapshot.counts[rule.field];
    if (count > 0) {
      blockers.push({ code: rule.code, count, message: rule.message });
    }
  }

  if (snapshot.counts.workflowTasks < options.minWorkflowTasks) {
    blockers.push({
      code: "INSUFFICIENT_WORKFLOW_SAMPLE",
      count: snapshot.counts.workflowTasks,
      message: `Workflow sample is below the required ${options.minWorkflowTasks} tasks.`,
    });
  }

  const observedCapabilities = new Set(snapshot.observedCapabilityKeys);
  const missingCapabilityKeys = options.requiredCapabilityKeys.filter(
    (key) => !observedCapabilities.has(key),
  );
  if (missingCapabilityKeys.length > 0) {
    blockers.push({
      code: "MISSING_CAPABILITY_COVERAGE",
      count: missingCapabilityKeys.length,
      message: "One or more registered Workflow capabilities have no task in the evidence window.",
    });
  }

  if (options.mode === "deletion") {
    if (snapshot.windowHours < 7 * 24) {
      blockers.push({
        code: "ROLLBACK_WINDOW_TOO_SHORT",
        count: snapshot.windowHours,
        message: "Deletion evidence must cover at least seven complete days.",
      });
    }
    for (const rule of [
      {
        field: "legacyTasks",
        code: "LEGACY_TASKS_IN_WINDOW",
        message: "Legacy-engine tasks were created during the deletion evidence window.",
      },
      {
        field: "activeLegacyTasks",
        code: "ACTIVE_LEGACY_TASKS",
        message: "Legacy generation tasks are still queued or running.",
      },
      {
        field: "activePaymentNotifications",
        code: "ACTIVE_PAYMENT_NOTIFICATIONS",
        message: "Payment notifications are still pending or processing.",
      },
      {
        field: "failedPaymentNotifications",
        code: "FAILED_PAYMENT_NOTIFICATIONS",
        message: "Failed payment notifications require explicit reconciliation.",
      },
    ] as const) {
      const count = snapshot.counts[rule.field];
      if (count > 0) blockers.push({ code: rule.code, count, message: rule.message });
    }
  }

  return {
    mode: options.mode,
    automatedChecksPassed: blockers.length === 0,
    blockers,
    missingCapabilityKeys,
    manualEvidenceRequired:
      options.mode === "deletion" ? DELETION_MANUAL_EVIDENCE : CANARY_MANUAL_EVIDENCE,
  };
}
