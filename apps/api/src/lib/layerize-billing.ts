import { extractImageTaskPayload } from "@repo/shared";

/**
 * Removes the legacy free-first-run marker from a stored Layerize payload so a
 * retry is charged like any other run. Earlier code wrote it; nothing reads it now.
 */
export function withoutLegacyLayerizeBilling(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  try {
    const tagged = extractImageTaskPayload(payload);
    if (tagged.operation !== "decompose" || !tagged.metadata?.layerizeBilling) return payload;
    const { layerizeBilling: _legacy, ...metadata } = tagged.metadata;
    return { ...payload, metadata };
  } catch {
    return payload;
  }
}
