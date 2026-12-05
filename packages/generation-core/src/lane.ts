export type BackoffPolicy = {
  baseMs: number;
  maxMs: number;
  jitterRatio?: number;
  seed?: string;
};

export type ProviderLaneLease = {
  laneKey: string;
  taskId: string;
  attemptId: string;
  leaseToken: string;
  expiresAtMs: number;
};

export type ProviderLaneCandidate = {
  laneKey: string;
  taskId: string;
  attemptId: string;
  leaseToken: string;
};

export type ProviderLaneDecision =
  | { kind: "acquired" | "renewed"; lease: ProviderLaneLease }
  | {
      kind: "wait";
      activeLeaseCount: number;
      backoffMs: number;
      retryAtMs: number;
    }
  | { kind: "rejected"; reason: "lease_token_mismatch" };

function assertBackoffPolicy(policy: BackoffPolicy): void {
  if (!Number.isFinite(policy.baseMs) || policy.baseMs <= 0) {
    throw new Error("backoff baseMs must be positive");
  }
  if (!Number.isFinite(policy.maxMs) || policy.maxMs < policy.baseMs) {
    throw new Error("backoff maxMs must be at least baseMs");
  }
  if (
    policy.jitterRatio !== undefined &&
    (!Number.isFinite(policy.jitterRatio) || policy.jitterRatio < 0 || policy.jitterRatio > 1)
  ) {
    throw new Error("backoff jitterRatio must be between 0 and 1");
  }
}

function stableFraction(seed: string): number {
  let hash = 2_166_136_261;
  for (const character of seed) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0) / 4_294_967_295;
}

export function calculateBackoffMs(attempt: number, policy: BackoffPolicy): number {
  if (!Number.isInteger(attempt) || attempt < 0) {
    throw new Error("backoff attempt must be a non-negative integer");
  }
  assertBackoffPolicy(policy);

  const exponential = Math.min(policy.maxMs, policy.baseMs * 2 ** Math.min(attempt, 30));
  const jitterRatio = policy.jitterRatio ?? 0;
  const jitterMultiplier = 1 - jitterRatio + stableFraction(policy.seed ?? "") * 2 * jitterRatio;
  return Math.min(policy.maxMs, Math.max(0, Math.round(exponential * jitterMultiplier)));
}

export function decideProviderLaneLease(input: {
  candidate: ProviderLaneCandidate;
  activeLeases: readonly ProviderLaneLease[];
  laneLimit: number;
  nowMs: number;
  leaseDurationMs: number;
  retryAttempt: number;
  retryPolicy: BackoffPolicy;
}): ProviderLaneDecision {
  if (!Number.isInteger(input.laneLimit) || input.laneLimit < 1) {
    throw new Error("laneLimit must be a positive integer");
  }
  if (
    !Number.isFinite(input.nowMs) ||
    !Number.isFinite(input.leaseDurationMs) ||
    input.leaseDurationMs <= 0
  ) {
    throw new Error("nowMs must be finite and leaseDurationMs must be positive");
  }

  const liveLeases = input.activeLeases.filter(
    (lease) => lease.laneKey === input.candidate.laneKey && lease.expiresAtMs > input.nowMs,
  );
  const existing = liveLeases.find(
    (lease) =>
      lease.taskId === input.candidate.taskId && lease.attemptId === input.candidate.attemptId,
  );

  if (existing && existing.leaseToken !== input.candidate.leaseToken) {
    return { kind: "rejected", reason: "lease_token_mismatch" };
  }

  if (existing) {
    return {
      kind: "renewed",
      lease: { ...existing, expiresAtMs: input.nowMs + input.leaseDurationMs },
    };
  }

  if (liveLeases.length >= input.laneLimit) {
    const backoffMs = calculateBackoffMs(input.retryAttempt, input.retryPolicy);
    return {
      kind: "wait",
      activeLeaseCount: liveLeases.length,
      backoffMs,
      retryAtMs: input.nowMs + backoffMs,
    };
  }

  return {
    kind: "acquired",
    lease: {
      ...input.candidate,
      expiresAtMs: input.nowMs + input.leaseDurationMs,
    },
  };
}
