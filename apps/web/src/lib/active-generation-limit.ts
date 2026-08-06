import { ERROR_CODES } from "@repo/shared";

export interface ActiveGenerationLimitDetails {
  limit: number | null;
  activeCount: number | null;
  upgradeAvailable: boolean;
}

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : null;
}

export function isActiveGenerationLimitError(code: string | undefined) {
  return code === ERROR_CODES.ACTIVE_GENERATION_LIMIT_REACHED;
}

export function parseActiveGenerationLimitDetails(
  details: Record<string, unknown> | undefined,
): ActiveGenerationLimitDetails {
  return {
    limit: readCount(details?.limit),
    activeCount: readCount(details?.activeCount),
    upgradeAvailable: details?.upgradeAvailable !== false,
  };
}
