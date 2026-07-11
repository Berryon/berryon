import { z } from "zod";
import { PLAN_TIERS } from "../config/plans";

export const devPlanStateSchema = z.object({
  tier: z.enum(PLAN_TIERS),
  scenario: z.enum(["active", "canceling", "past_due"]).default("active"),
  balancePreset: z.enum(["empty", "half", "full"]).default("full"),
  billingInterval: z.enum(["monthly", "annual"]).default("monthly"),
});

export type DevPlanStateInput = z.infer<typeof devPlanStateSchema>;
export type DevPlanScenario = DevPlanStateInput["scenario"];
export type DevPlanBalancePreset = DevPlanStateInput["balancePreset"];
