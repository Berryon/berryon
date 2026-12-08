import { z } from "zod";
import { isWholeCentsUsd } from "../config/billing";

/** Development-only: set the signed-in account's balance to test paywalls and costs. */
export const devBalanceStateSchema = z.object({
  balanceUsd: z.number().min(0).max(1000).refine(isWholeCentsUsd, "Balance must be whole cents"),
});

export type DevBalanceStateInput = z.infer<typeof devBalanceStateSchema>;
