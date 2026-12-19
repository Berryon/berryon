import type { PricingTariffSnapshot } from "./pricing-tariffs";

export const MICRO_USD_MIN = 1;
export const MICRO_USD_MAX = 500_000_000;

let activePricingTariffs: PricingTariffSnapshot | null = null;
let pricingTariffStoreVersion = 0;
const pricingTariffListeners = new Set<() => void>();

export function canonicalTariffJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map((entry) => canonicalTariffJson(entry)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return `{${entries
    .map(([key, entry]) => `${JSON.stringify(key)}:${canonicalTariffJson(entry)}`)
    .join(",")}}`;
}

export function getActivePricingTariffs(): PricingTariffSnapshot | null {
  return activePricingTariffs;
}

export function setActivePricingTariffs(snapshot: PricingTariffSnapshot | null): void {
  if (canonicalTariffJson(snapshot) === canonicalTariffJson(activePricingTariffs)) return;
  activePricingTariffs = snapshot;
  pricingTariffStoreVersion += 1;
  for (const listener of [...pricingTariffListeners]) listener();
}

export function subscribePricingTariffs(listener: () => void): () => void {
  pricingTariffListeners.add(listener);
  return () => {
    pricingTariffListeners.delete(listener);
  };
}

export function getPricingTariffStoreVersion(): number {
  return pricingTariffStoreVersion;
}

export function isGenerationModelPaused(
  target: { modelId?: string; provider?: string; providerModel?: string },
  tariffs?: PricingTariffSnapshot | null,
): boolean {
  const snapshot = tariffs === undefined ? getActivePricingTariffs() : tariffs;
  const pausedModels = snapshot?.pausedModels;
  if (!pausedModels?.length) return false;
  const candidates = new Set<string>();
  if (target.modelId) candidates.add(target.modelId);
  if (target.providerModel) candidates.add(target.providerModel);
  if (target.provider) {
    candidates.add(`${target.provider}/*`);
    if (target.providerModel) candidates.add(`${target.provider}/${target.providerModel}`);
  }
  return pausedModels.some((entry) => candidates.has(entry));
}
