/**
 * DeepSeek list prices for Agent conversations.
 *
 * Agent runs are charged DeepSeek's public list price plus the usage margin
 * (see `chargedMicroUsdFromSupplierNanoUsd`). Rates are stored in thousandths
 * of a US dollar per 1M tokens, which is exactly nano-USD per token, so every
 * cost is an integer number of nano-USD. Only a run's total is rounded, to the
 * nearest micro-USD.
 */

import { BERRYON_USAGE_MARKUP_RATE } from "./pricing";

/** Rates in milli-USD per 1M tokens, which equals nano-USD per token. */
export interface DeepSeekTokenRates {
  cacheHitInput: number;
  cacheMissInput: number;
  output: number;
}

export type DeepSeekPricedModel = "deepseek-flash" | "deepseek-v4-pro";

export interface DeepSeekPriceTable {
  /** First instant (UTC) the table applies to. */
  effectiveFrom: string;
  source: string;
  models: Record<DeepSeekPricedModel, { offPeak: DeepSeekTokenRates; peak: DeepSeekTokenRates }>;
  /** Standalone `/tools/search` and `/tools/fetch` calls, per successful request. */
  webToolNanoUsdPerRequest: number;
}

export const NANO_USD_PER_MICRO_USD = 1_000;

/** Newest last. Add a new entry when DeepSeek changes its prices; old runs keep their table. */
export const DEEPSEEK_PRICE_TABLES: readonly DeepSeekPriceTable[] = [
  {
    effectiveFrom: "2026-12-08T00:00:00Z",
    source: "https://api-docs.deepseek.com/quick_start/pricing (2026-12-08)",
    models: {
      // DeepSeek-V4.1-Flash
      "deepseek-flash": {
        offPeak: { cacheHitInput: 3, cacheMissInput: 150, output: 600 },
        peak: { cacheHitInput: 6, cacheMissInput: 300, output: 1_200 },
      },
      "deepseek-v4-pro": {
        offPeak: { cacheHitInput: 22, cacheMissInput: 660, output: 1_980 },
        peak: { cacheHitInput: 44, cacheMissInput: 1_320, output: 3_960 },
      },
    },
    // $0.75 per 1,000 requests
    webToolNanoUsdPerRequest: 750_000,
  },
];

/** Persisted model ids mapped to the table entry that prices them. */
const DEEPSEEK_MODEL_ALIASES: Record<string, DeepSeekPricedModel> = {
  "deepseek-flash": "deepseek-flash",
  "deepseek-v4-flash": "deepseek-flash",
  "deepseek-v4.1-flash": "deepseek-flash",
  "deepseek-v4-flash-vision": "deepseek-flash",
  "deepseek-v4-pro": "deepseek-v4-pro",
};

/**
 * Chinese statutory holidays, when DeepSeek's peak rates do not apply.
 * Sources: State Council notices 国办发明电〔2025〕7号 (2026,
 * https://www.gov.cn/zhengce/content/202511/content_7047090.htm) and
 * 国办发明电〔2026〕10号 (2027,
 * https://www.gov.cn/zhengce/content/202611/content_7085101.htm).
 * Weekend make-up workdays (调休上班) stay off-peak because peak hours only
 * apply Monday to Friday. Extend this list when the 2028 notice is published.
 */
export const CHINA_PUBLIC_HOLIDAYS: ReadonlySet<string> = new Set([
  // 2026
  "2026-01-01",
  "2026-01-02",
  "2026-01-03",
  "2026-02-15",
  "2026-02-16",
  "2026-02-17",
  "2026-02-18",
  "2026-02-19",
  "2026-02-20",
  "2026-02-21",
  "2026-02-22",
  "2026-02-23",
  "2026-04-04",
  "2026-04-05",
  "2026-04-06",
  "2026-05-01",
  "2026-05-02",
  "2026-05-03",
  "2026-05-04",
  "2026-05-05",
  "2026-06-19",
  "2026-06-20",
  "2026-06-21",
  "2026-09-25",
  "2026-09-26",
  "2026-09-27",
  "2026-10-01",
  "2026-10-02",
  "2026-10-03",
  "2026-10-04",
  "2026-10-05",
  "2026-10-06",
  "2026-10-07",
  // 2027
  "2027-01-01",
  "2027-01-02",
  "2027-01-03",
  "2027-02-05",
  "2027-02-06",
  "2027-02-07",
  "2027-02-08",
  "2027-02-09",
  "2027-02-10",
  "2027-02-11",
  "2027-02-12",
  "2027-02-13",
  "2027-04-03",
  "2027-04-04",
  "2027-04-05",
  "2027-05-01",
  "2027-05-02",
  "2027-05-03",
  "2027-05-04",
  "2027-05-05",
  "2027-06-09",
  "2027-09-15",
  "2027-10-01",
  "2027-10-02",
  "2027-10-03",
  "2027-10-04",
  "2027-10-05",
  "2027-10-06",
  "2027-10-07",
]);

/**
 * Peak hours are 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday, except
 * Chinese public holidays. Those hours fall on the same calendar date in
 * Beijing (UTC+8), so the UTC date is the holiday date.
 */
export function isDeepSeekPeakTime(at: Date): boolean {
  const weekday = at.getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  const hour = at.getUTCHours();
  if (!((hour >= 1 && hour < 4) || (hour >= 6 && hour < 10))) return false;
  return !CHINA_PUBLIC_HOLIDAYS.has(at.toISOString().slice(0, 10));
}

export function deepSeekPriceTableAt(at: Date): DeepSeekPriceTable {
  let table = DEEPSEEK_PRICE_TABLES[0]!;
  for (const candidate of DEEPSEEK_PRICE_TABLES) {
    if (Date.parse(candidate.effectiveFrom) <= at.getTime()) table = candidate;
  }
  return table;
}

export function resolveDeepSeekPricedModel(
  provider: string | null | undefined,
  model: string | null | undefined,
): DeepSeekPricedModel | null {
  if (provider && provider !== "deepseek") return null;
  return DEEPSEEK_MODEL_ALIASES[model?.trim().toLowerCase() ?? ""] ?? null;
}

function mostExpensiveRates(table: DeepSeekPriceTable): DeepSeekTokenRates {
  const all = Object.values(table.models).flatMap((model) => [model.offPeak, model.peak]);
  return {
    cacheHitInput: Math.max(...all.map((rates) => rates.cacheHitInput)),
    cacheMissInput: Math.max(...all.map((rates) => rates.cacheMissInput)),
    output: Math.max(...all.map((rates) => rates.output)),
  };
}

/** The token counts persisted for one model call (`agent_steps.usage`). */
export interface AgentModelUsageRecord {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheMissInputTokens?: number;
  reasoningTokens?: number;
}

export interface DeepSeekBillableTokens {
  cacheHitInputTokens: number;
  cacheMissInputTokens: number;
  /** Includes reasoning tokens: DeepSeek reports them inside `completion_tokens`. */
  outputTokens: number;
}

function tokenCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : undefined;
}

export function deepSeekBillableTokens(
  usage: AgentModelUsageRecord | null | undefined,
): DeepSeekBillableTokens {
  const input = tokenCount(usage?.inputTokens);
  const hit = tokenCount(usage?.cacheReadInputTokens) ?? 0;
  const miss =
    tokenCount(usage?.cacheMissInputTokens) ?? (input === undefined ? 0 : Math.max(0, input - hit));
  return {
    cacheHitInputTokens: hit,
    cacheMissInputTokens: miss,
    outputTokens: tokenCount(usage?.outputTokens) ?? 0,
  };
}

export interface DeepSeekCallPrice extends DeepSeekBillableTokens {
  /** The table entry used, or null when the model is unknown and the highest rates applied. */
  pricedModel: DeepSeekPricedModel | null;
  peak: boolean;
  priceTable: string;
  nanoUsd: number;
}

/** Prices one model call at the rates in force when it ran. */
export function priceDeepSeekCall(input: {
  provider?: string | null;
  model: string | null | undefined;
  at: Date;
  usage: AgentModelUsageRecord | null | undefined;
}): DeepSeekCallPrice {
  const table = deepSeekPriceTableAt(input.at);
  const pricedModel = resolveDeepSeekPricedModel(input.provider, input.model);
  const peak = isDeepSeekPeakTime(input.at);
  const rates = pricedModel
    ? table.models[pricedModel][peak ? "peak" : "offPeak"]
    : mostExpensiveRates(table);
  const tokens = deepSeekBillableTokens(input.usage);
  return {
    ...tokens,
    pricedModel,
    peak,
    priceTable: table.effectiveFrom,
    nanoUsd:
      tokens.cacheHitInputTokens * rates.cacheHitInput +
      tokens.cacheMissInputTokens * rates.cacheMissInput +
      tokens.outputTokens * rates.output,
  };
}

/** Prices standalone DeepSeek search and fetch requests. */
export function priceDeepSeekWebRequests(requests: number, at: Date): number {
  return Math.max(0, Math.round(requests)) * deepSeekPriceTableAt(at).webToolNanoUsdPerRequest;
}

/** Rounds a nano-USD total to the nearest whole micro-USD for the ledger. */
export function nanoUsdToMicroUsd(nanoUsd: number): number {
  return Math.round(nanoUsd / NANO_USD_PER_MICRO_USD);
}

/**
 * The balance charge for a supplier cost in nano-USD: the cost plus the usage
 * margin, rounded once to the nearest whole micro-USD.
 */
export function chargedMicroUsdFromSupplierNanoUsd(nanoUsd: number): number {
  return Math.max(
    0,
    Math.round((nanoUsd * (1 + BERRYON_USAGE_MARKUP_RATE)) / NANO_USD_PER_MICRO_USD),
  );
}
